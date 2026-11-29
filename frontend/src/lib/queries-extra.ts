import { queryAll, queryOne } from "./db";
import { getKpis, getRedFlagsReport } from "./queries-eg";
import { foldQueryTerm, sqlAccentFold } from "./text-search";
import {
  CompanyPartnerSummary,
  getCompanyProfilesMap,
  normalizeCnpj14,
} from "./company-qsa";

export interface AdministrationRow {
  id: number;
  record_key: string;
  role_group: "PREFEITO" | "VICE_PREFEITO" | "SECRETARIO";
  role_title: string;
  department_name: string;
  person_name: string;
  party_abbr: string | null;
  mandate_period: string;
  status: string;
  notes: string | null;
  official_verify_url: string;
  payload_sha256: string | null;
  collected_at: string;
}

export interface CouncilMandateRow {
  id: number;
  sapl_parlamentar_id: number;
  ballot_name: string;
  full_name: string;
  party_abbr: string | null;
  legislature_label: string;
  start_year: number;
  end_year: number;
  is_titular: number;
  total_mandates: number;
  official_verify_url: string;
  payload_sha256: string | null;
  collected_at: string;
}

export interface MunicipalLawRow {
  id: number;
  sapl_norma_id: number;
  norma_type: string;
  norma_number: string;
  year: number;
  title: string;
  summary: string;
  law_date: string | null;
  publication_date: string | null;
  pdf_url: string | null;
  official_verify_url: string;
  payload_sha256: string | null;
  collected_at: string;
}

export interface LegislativeMatterRow {
  id: number;
  sapl_materia_id: number;
  matter_type: string;
  matter_number: string;
  year: number;
  title: string;
  summary: string;
  presentation_date: string | null;
  in_tramitation: number;
  author_name: string | null;
  pdf_url: string | null;
  official_verify_url: string;
  payload_sha256: string | null;
  collected_at: string;
}

export interface ExpenseStageSummary {
  event_type: string;
  count: number;
  total_cents: number;
}

export interface TopSupplierSummary {
  supplier_name: string;
  supplier_doc: string;
  agency_name: string;
  entries_count: number;
  total_cents: number;
  partners?: CompanyPartnerSummary[];
  legal_nature?: string | null;
}

export interface MonthlyExpenseCoverage {
  year: number;
  month: number;
  entries_count: number;
  total_cents: number;
}

export interface InvestigativeStory {
  slug: string;
  order: number;
  kicker: string;
  attentionBadge: string;
  badgeVariant: "red" | "gold" | "green" | "accent";
  title: string;
  lead: string;
  headlineStatLabel: string;
  headlineStatValue: string;
  readTime: string;
  officialSourceName: string;
  officialSourceUrl: string;
  sampleSha256: string;
  relatedHref: string;
  relatedCta: string;
  highlights: string[];
  sections: Array<{ heading: string; body: string }>;
}

function formatMoneySimple(cents: number): string {
  const val = (Number(cents || 0) || 0) / 100;
  return val.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getAdministrationAndCouncil() {
  const executives = queryAll<AdministrationRow>(
    `SELECT *
     FROM municipal_administration
     WHERE role_group IN ('PREFEITO', 'VICE_PREFEITO')
     ORDER BY mandate_period DESC,
              CASE role_group WHEN 'PREFEITO' THEN 1 ELSE 2 END,
              id ASC`
  );

  const secretaries = queryAll<AdministrationRow>(
    `SELECT *
     FROM municipal_administration
     WHERE role_group = 'SECRETARIO'
     ORDER BY mandate_period DESC, department_name ASC`
  );

  const councilMandates = queryAll<CouncilMandateRow>(
    `SELECT *
     FROM council_mandates
     ORDER BY start_year DESC, is_titular DESC, ballot_name ASC`
  );

  const electionYears = queryAll<{ year: number }>(
    `SELECT DISTINCT year
     FROM politician_history
     WHERE electoral_unit = '64033'
     ORDER BY year DESC`
  ).map((r) => r.year);

  return { executives, secretaries, councilMandates, electionYears };
}

export function getPoliticianElectoralTimeline(personId: number) {
  return queryAll<{
    id: number;
    year: number;
    office: string;
    party_abbr: string;
    candidate_number: string | null;
    result: string;
    candidacy_status: string;
    tse_candidacy_id: string | null;
    official_verify_url: string | null;
    payload_sha256: string | null;
  }>(
    `SELECT id, year, office, party_abbr, candidate_number, result, candidacy_status,
            tse_candidacy_id, official_verify_url, payload_sha256
     FROM politician_history
     WHERE person_id = ? AND electoral_unit = '64033'
     ORDER BY year DESC, id DESC`,
    personId
  );
}

export function getCamaraRecords(filters?: {
  q?: string;
  year?: string;
  normaType?: string;
  matterType?: string;
  tramitation?: string;
  limit?: number;
  offset?: number;
}) {
  const limit = Math.min(Math.max(Number(filters?.limit ?? 30), 1), 100);
  const offset = Math.max(Number(filters?.offset ?? 0), 0);

  const lawClauses: string[] = ["1=1"];
  const lawParams: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    lawClauses.push(
      `(${sqlAccentFold("title")} LIKE ? OR ${sqlAccentFold("summary")} LIKE ? OR ${sqlAccentFold("norma_number")} LIKE ?)`
    );
    lawParams.push(like, like, like);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      lawClauses.push("year = ?");
      lawParams.push(yr);
    }
  }
  if (filters?.normaType && filters.normaType !== "ALL") {
    lawClauses.push("norma_type = ?");
    lawParams.push(filters.normaType);
  }

  const lawTotalRow = queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM municipal_laws WHERE ${lawClauses.join(" AND ")}`,
    ...lawParams
  );
  const laws = queryAll<MunicipalLawRow>(
    `SELECT * FROM municipal_laws
     WHERE ${lawClauses.join(" AND ")}
     ORDER BY year DESC, COALESCE(law_date, '') DESC, sapl_norma_id DESC
     LIMIT ? OFFSET ?`,
    ...lawParams,
    limit,
    offset
  );

  const matClauses: string[] = ["1=1"];
  const matParams: Array<string | number> = [];

  if (filters?.q && filters.q.trim()) {
    const like = `%${foldQueryTerm(filters.q.trim())}%`;
    matClauses.push(
      `(${sqlAccentFold("title")} LIKE ? OR ${sqlAccentFold("summary")} LIKE ? OR ${sqlAccentFold("matter_number")} LIKE ? OR ${sqlAccentFold("COALESCE(author_name,'')")} LIKE ?)`
    );
    matParams.push(like, like, like, like);
  }
  if (filters?.year && filters.year !== "ALL") {
    const yr = Number(filters.year);
    if (Number.isInteger(yr)) {
      matClauses.push("year = ?");
      matParams.push(yr);
    }
  }
  if (filters?.matterType && filters.matterType !== "ALL") {
    matClauses.push("matter_type = ?");
    matParams.push(filters.matterType);
  }
  if (filters?.tramitation === "1" || filters?.tramitation === "0") {
    matClauses.push("in_tramitation = ?");
    matParams.push(Number(filters.tramitation));
  }

  const matterTotalRow = queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM legislative_matters WHERE ${matClauses.join(" AND ")}`,
    ...matParams
  );
  const matters = queryAll<LegislativeMatterRow>(
    `SELECT * FROM legislative_matters
     WHERE ${matClauses.join(" AND ")}
     ORDER BY year DESC, COALESCE(presentation_date, '') DESC, sapl_materia_id DESC
     LIMIT ? OFFSET ?`,
    ...matParams,
    limit,
    offset
  );

  const lawYears = queryAll<{ year: number }>("SELECT DISTINCT year FROM municipal_laws ORDER BY year DESC").map(
    (r) => r.year
  );
  const matterYears = queryAll<{ year: number }>(
    "SELECT DISTINCT year FROM legislative_matters ORDER BY year DESC"
  ).map((r) => r.year);
  const years = Array.from(new Set([...lawYears, ...matterYears])).sort((a, b) => b - a);

  const normaTypes = queryAll<{ norma_type: string }>(
    "SELECT DISTINCT norma_type FROM municipal_laws ORDER BY norma_type ASC"
  ).map((r) => r.norma_type);

  const matterTypes = queryAll<{ matter_type: string }>(
    "SELECT DISTINCT matter_type FROM legislative_matters ORDER BY matter_type ASC"
  ).map((r) => r.matter_type);

  return {
    laws,
    lawsTotalCount: Number(lawTotalRow?.cnt ?? 0),
    matters,
    mattersTotalCount: Number(matterTotalRow?.cnt ?? 0),
    years,
    normaTypes,
    matterTypes,
  };
}

export function getExpensesAggregatedSummary() {
  const byStage = queryAll<ExpenseStageSummary>(
    `SELECT event_type, COUNT(*) AS count, COALESCE(SUM(amount_cents), 0) AS total_cents
     FROM municipal_expenses_tcesp
     GROUP BY event_type
     ORDER BY total_cents DESC`
  );

  const byMonth = queryAll<MonthlyExpenseCoverage>(
    `SELECT year, month, COUNT(*) AS entries_count, COALESCE(SUM(amount_cents), 0) AS total_cents
     FROM municipal_expenses_tcesp
     GROUP BY year, month
     ORDER BY year DESC, month DESC`
  );

  const rawTopSuppliers = queryAll<TopSupplierSummary>(
    `SELECT supplier_name,
            COALESCE(MAX(supplier_cpf_cnpj), MAX(supplier_doc_raw), 'Não informado') AS supplier_doc,
            agency_name,
            COUNT(*) AS entries_count,
            COALESCE(SUM(amount_cents), 0) AS total_cents
     FROM municipal_expenses_tcesp
     WHERE UPPER(event_type) LIKE '%PAGO%'
        OR UPPER(event_type) LIKE '%LIQUIDADO%'
     GROUP BY supplier_name, agency_name
     ORDER BY total_cents DESC
     LIMIT 10`
  );

  const supplierProfiles = getCompanyProfilesMap(rawTopSuppliers.map((s) => s.supplier_doc));
  const topSuppliers = rawTopSuppliers.map((s) => {
    const profile = supplierProfiles.get(normalizeCnpj14(s.supplier_doc));
    return {
      ...s,
      partners: profile?.partners ?? [],
      legal_nature: profile?.legal_nature ?? null,
    };
  });

  return { byStage, byMonth, topSuppliers };
}

export function getInvestigativeStories(): InvestigativeStory[] {
  const kpis = getKpis();
  const { rf1, rf2, rf3 } = getRedFlagsReport();
  const { byStage, topSuppliers } = getExpensesAggregatedSummary();

  const topTransfer = queryOne<{
    transfer_code: string;
    parliamentarian_name: string;
    amount_total_cents: number;
    amount_paid_cents: number;
    object_description: string;
    year: number;
    payload_sha256: string;
    official_verify_url: string;
  }>(
    `SELECT transfer_code, parliamentarian_name, amount_total_cents, amount_paid_cents,
            object_description, year, payload_sha256, official_verify_url
     FROM municipal_transfers
     ORDER BY amount_total_cents DESC
     LIMIT 1`
  );

  const transfersTotals = queryOne<{
    total_count: number;
    total_cents: number;
    paid_cents: number;
  }>(
    `SELECT COUNT(*) AS total_count,
            COALESCE(SUM(amount_total_cents), 0) AS total_cents,
            COALESCE(SUM(amount_paid_cents), 0) AS paid_cents
     FROM municipal_transfers`
  );

  const topContract = queryOne<{
    contract_number: string;
    supplier_name: string;
    current_amount_cents: number;
    agency_name: string;
    object_description: string;
    payload_sha256: string;
    official_verify_url: string;
  }>(
    `SELECT contract_number, supplier_name, current_amount_cents, agency_name,
            object_description, payload_sha256, official_verify_url
     FROM municipal_contracts_tcesp
     ORDER BY current_amount_cents DESC
     LIMIT 1`
  );

  const latestLaw = queryOne<MunicipalLawRow>(
    `SELECT * FROM municipal_laws ORDER BY year DESC, sapl_norma_id DESC LIMIT 1`
  );
  const latestMatter = queryOne<LegislativeMatterRow>(
    `SELECT * FROM legislative_matters ORDER BY year DESC, sapl_materia_id DESC LIMIT 1`
  );
  const adminSample = queryOne<AdministrationRow>(
    `SELECT * FROM municipal_administration WHERE mandate_period = '2025-2028' AND role_group = 'PREFEITO' LIMIT 1`
  );

  const paidStage = byStage.find((s) => s.event_type.toUpperCase().includes("PAGO"));
  const empenhadoStage = byStage.find((s) => s.event_type.toUpperCase().includes("EMPENHADO"));
  const totalTransfersCents = Number(transfersTotals?.total_cents ?? kpis.valor_total_dinheiro_chegou_cents);
  const totalPaidTransfersCents = Number(transfersTotals?.paid_cents ?? 0);
  const paidPct = totalTransfersCents > 0 ? Math.round((totalPaidTransfersCents / totalTransfersCents) * 100) : 0;

  const firstRf3 = rf3[0];
  const topSupplier = topSuppliers[0];

  const totalAlerts =
    kpis.redflags_doador_fornecedor +
    kpis.redflags_fornecedor_sancionado +
    kpis.redflags_concentracao +
    kpis.redflags_socios_comum;

  return [
    {
      slug: "dinheiro-federal-emendas-embu-guacu",
      order: 1,
      kicker: "APURAÇÃO 01 · VERBAS DE BRASÍLIA",
      attentionBadge: "DINHEIRO PÚBLICO",
      badgeVariant: "green",
      title: `Para onde foram os ${formatMoneySimple(totalTransfersCents)} enviados de Brasília para Embu-Guaçu?`,
      lead:
        "Levantamento oficial mostra quantos recursos chegaram por meio de emendas de deputados, quanto já caiu na conta da Prefeitura e quais obras e serviços receberam esse dinheiro.",
      headlineStatLabel: "Total em planos federais rastreados",
      headlineStatValue: formatMoneySimple(totalTransfersCents),
      readTime: "3 min de leitura",
      officialSourceName: "Portal Transferegov · Governo Federal",
      officialSourceUrl:
        topTransfer?.official_verify_url ||
        "https://api.transferegov.gestao.gov.br/transferenciasespeciais/plano_acao",
      sampleSha256: topTransfer?.payload_sha256 || "",
      relatedHref: "/dinheiro-que-chegou",
      relatedCta: "Abrir painel Dinheiro que Chegou",
      highlights: [
        `${kpis.total_planos_dinheiro_chegou} planos de transferência registrados para o CNPJ da Prefeitura.`,
        `Desse total, ${formatMoneySimple(totalPaidTransfersCents)} (${paidPct}%) já constam como pagos via Ordem Bancária.`,
        topTransfer
          ? `Maior repasse mapeado: ${formatMoneySimple(topTransfer.amount_total_cents)} via ${topTransfer.parliamentarian_name} (${topTransfer.year}).`
          : "Acompanhe ano a ano os repasses de saúde, asfalto e custeio.",
      ],
      sections: [
        {
          heading: "O que são essas emendas, em português claro?",
          body:
            "Todos os anos, deputados federais e senadores destinam parte do orçamento de Brasília diretamente para as cidades. Esse dinheiro entra no caixa da Prefeitura em contas específicas — e cada morador tem o direito de saber quem mandou a verba e se ela foi usada para asfalto, posto de saúde, creche ou custeio da máquina pública.",
        },
        {
          heading: "O que encontramos nos cofres de Embu-Guaçu",
          body: topTransfer
            ? `Nos documentos oficiais analisados, ${kpis.total_planos_dinheiro_chegou} planos somam ${formatMoneySimple(
                totalTransfersCents
              )}. Um dos principais repasses (${topTransfer.transfer_code}, de ${
                topTransfer.year
              }) veio indicado por ${topTransfer.parliamentarian_name}, no valor de ${formatMoneySimple(
                topTransfer.amount_total_cents
              )}, destinado a: ${topTransfer.object_description}`
            : `Foram rastreados ${kpis.total_planos_dinheiro_chegou} planos somando ${formatMoneySimple(
                totalTransfersCents
              )} destinados ao município.`,
        },
        {
          heading: "Como o cidadão deve fiscalizar a entrega",
          body:
            "Ver o dinheiro aprovado no papel é apenas o primeiro passo. Quando um repasse aparece como 'Pago por Ordem Bancária', significa que a União já depositou na conta da Prefeitura. A partir daí, vale cruzar o objetivo da emenda com os contratos e pagamentos reais publicados no painel Despesas e Contratos.",
        },
      ],
    },
    {
      slug: "contratos-empresas-e-gastos-municipais",
      order: 2,
      kicker: "APURAÇÃO 02 · CONTAS DA PREFEITURA E CÂMARA",
      attentionBadge: "ALTA ATENÇÃO",
      badgeVariant: "gold",
      title: `Raio-X dos gastos: ${kpis.total_contratos_municipais} contratos e ${kpis.total_despesas_tcesp.toLocaleString("pt-BR")} pagamentos sob lupa`,
      lead:
        "Entenda a diferença entre dinheiro reservado e dinheiro efetivamente pago — e veja quais empresas concentram os maiores contratos da cidade.",
      headlineStatLabel: "Volume total em contratos mapeados",
      headlineStatValue: formatMoneySimple(kpis.valor_total_contratos_cents),
      readTime: "4 min de leitura",
      officialSourceName: "TCE-SP e Portal Nacional de Contratações Públicas",
      officialSourceUrl:
        topContract?.official_verify_url || "https://transparencia.tce.sp.gov.br/municipio/embu-guacu",
      sampleSha256: topContract?.payload_sha256 || "",
      relatedHref: "/despesas-contratos",
      relatedCta: "Consultar Despesas e Contratos",
      highlights: [
        empenhadoStage
          ? `Empenhos registrados (dinheiro reservado): ${empenhadoStage.count.toLocaleString("pt-BR")} registros totalizando ${formatMoneySimple(empenhadoStage.total_cents)}.`
          : `Contratos oficiais mapeados somam ${formatMoneySimple(kpis.valor_total_contratos_cents)}.`,
        paidStage
          ? `Pagamentos efetivos registrados no TCE-SP: ${paidStage.count.toLocaleString("pt-BR")} saídas somando ${formatMoneySimple(paidStage.total_cents)}.`
          : "Detalhamento mensal completo do TCE-SP disponível na aba Despesas Detalhadas.",
        topSupplier
          ? `Maior recebedor recente no recorte TCE-SP: ${topSupplier.supplier_name} (${formatMoneySimple(topSupplier.total_cents)}).`
          : "Lista completa de fornecedores disponível para busca instantânea.",
      ],
      sections: [
        {
          heading: "Por que tanta gente se confunde com 'Empenhado', 'Liquidado' e 'Pago'?",
          body:
            "Na contabilidade pública, o dinheiro passa por três estágios. 'Empenhado' é quando a Prefeitura reserva a verba para comprar algo; 'Liquidado' é quando o servidor atesta que o serviço foi entregue ou a obra andou; e 'Pago' é o momento em que o dinheiro de fato sai do banco para a empresa. Acompanhar os três evita achar que algo reservado já foi entregue.",
        },
        {
          heading: "Onde os maiores valores se concentram",
          body: topContract
            ? `O maior instrumento contratual localizado na base oficial envolve ${
                topContract.supplier_name
              } (contrato ${topContract.contract_number}), no valor de ${formatMoneySimple(
                topContract.current_amount_cents
              )} junto a ${topContract.agency_name}, para: ${topContract.object_description}.`
            : `Ao todo, ${kpis.total_contratos_municipais} contratos públicos foram catalogados para Embu-Guaçu.`,
        },
        {
          heading: "O perigo silencioso dos aditivos contratuais",
          body:
            "Um contrato assinado por um valor inicial pode crescer por meio de 'aditivos' (acréscimos de prazo ou de preço). Nossa auditoria compara o valor original com o valor atual e acende sinal amarelo sempre que um contrato cresce 25% ou mais além do previsto na abertura.",
        },
      ],
    },
    {
      slug: "troca-no-comando-prefeitura-8-anos",
      order: 3,
      kicker: "APURAÇÃO 03 · QUEM GOVERNA EMBU-GUAÇU",
      attentionBadge: "ÚLTIMOS 8+ ANOS",
      badgeVariant: "accent",
      title: "De 2017 a 2028: os prefeitos, o afastamento no comando e as 16 secretarias da cidade",
      lead:
        "Um retrato histórico acessível de quem assumiu o comando da Prefeitura, quem comanda cada pasta municipal e todos os políticos que disputaram votos na cidade.",
      headlineStatLabel: "Pessoas e gestores mapeados",
      headlineStatValue: `${kpis.total_politicos_locais.toLocaleString("pt-BR")} nomes · ${kpis.total_gestores_8anos} cargos`,
      readTime: "3 min de leitura",
      officialSourceName: "TSE, Prefeitura e Câmara de Embu-Guaçu",
      officialSourceUrl:
        adminSample?.official_verify_url || "https://embuguacu.sp.gov.br/",
      sampleSha256: adminSample?.payload_sha256 || "",
      relatedHref: "/politicos",
      relatedCta: "Explorar Prefeitos, Secretários e Vereadores",
      highlights: [
        "Linha do tempo cobrindo os mandatos de 2017–2020, 2021–2024 e o ciclo atual 2025–2028.",
        "Registro do afastamento cautelar do prefeito em julho de 2025 e posse do vice-prefeito no cargo titular.",
        `Histórico completo de candidaturas das eleições municipais e ${kpis.total_vereadores_sapl} parlamentares da Câmara.`,
      ],
      sections: [
        {
          heading: "Quem sentou na cadeira de prefeito na última década",
          body:
            "O portal reúne os registros eleitorais e administrativos desde o mandato 2017–2020 (Maria Lúcia Marques da Silva / MDB), passando pela gestão 2021–2024 (José Antonio Pereira / PTB e seu vice Rodolfo Andrade) até o ciclo 2025–2028 — marcado pela eleição de Sargento Neres (André Luiz Neres de Farias) e pela transição em julho de 2025 ao vice Neguinho do Conselho (Francisco José do Nascimento).",
        },
        {
          heading: "Quem manda nas 16 secretarias municipais",
          body:
            "Na ponta, são as secretarias que autorizam compras de remédios, merenda escolar, coleta de lixo, obras viárias e fiscalização. Organizamos a relação oficial das 16 pastas da Prefeitura (como Saúde, Educação, Obras, Segurança e Fazenda) para que o cidadão saiba exatamente a quem cobrar cada serviço público.",
        },
        {
          heading: "Patrimônio e doadores dos candidatos em 1 clique",
          body:
            "Em cada ficha de candidato ou parlamentar eleito em 2016, 2020 e 2024, qualquer morador pode consultar os bens declarados na Justiça Eleitoral e clicar direto no site oficial do TSE para conferir a autenticidade do documento.",
        },
      ],
    },
    {
      slug: "cruzamentos-doadores-socios-sancoes",
      order: 4,
      kicker: "APURAÇÃO 04 · ALERTAS DE CONTROLE SOCIAL",
      attentionBadge: `${totalAlerts} ALERTAS ATIVOS`,
      badgeVariant: "red",
      title: "Doadores de campanha, sócios repetidos e empresas punidas: entenda os sinais de alerta",
      lead:
        "Como o cruzamento automático de dados públicos ajuda a enxergar laços ocultos entre financiadores de campanha e fornecedores contratados pelo município.",
      headlineStatLabel: "Indícios sinalizados para verificação",
      headlineStatValue: `${totalAlerts} alertas automáticos`,
      readTime: "4 min de leitura",
      officialSourceName: "TSE · Receita Federal (QSA) · CGU · PNCP",
      officialSourceUrl:
        (firstRf3 && String(firstRf3.verify_url || "")) ||
        "https://portaldatransparencia.gov.br/sancoes",
      sampleSha256: (firstRf3 && String(firstRf3.sample_sha256 || "")) || "",
      relatedHref: "/red-flags",
      relatedCta: "Ver painel de Alertas e Rede de Vínculos",
      highlights: [
        `${rf1.length} correlação(ões) entre doadores eleitorais e empresas fornecedoras.`,
        `${rf2.length} alerta(s) envolvendo empresas com restrição cadastrada no portal de sanções da CGU.`,
        `${rf3.length} contrato(s) com concentração expressiva de fornecedor ou aumento acima de 25% em aditivos.`,
      ],
      sections: [
        {
          heading: "Regra de ouro: indício estatístico não é sentença",
          body:
            "Antes de tudo, é preciso responsabilidade jornalística e cidadã: quando o sistema aponta um 'Red Flag' (bandeira vermelha), isso NÃO significa automaticamente que houve crime. Uma empresa pode doar legalmente dentro dos limites da lei ou vencer uma concorrência limpa pelo menor preço. O alerta serve como uma lanterna para mostrar ao cidadão onde vale conferir o contrato completo.",
        },
        {
          heading: "Por que olhamos sócios em comum e CNPJs recém-abertos?",
          body:
            "Em investigações de contas públicas pelo país, os problemas mais frequentes aparecem quando várias empresas diferentes que disputam a mesma área pertencem aos mesmos sócios no cadastro da Receita Federal, ou quando uma firma aberta poucos meses antes já vence contratos milionários. Por isso monitoramos datas de abertura, aditivos e quadro societário.",
        },
        {
          heading: "Veja os fios conectados no mapa visual",
          body:
            "Para facilitar a leitura de quem não é auditor nem advogado, a aba 'Rede de Vínculos' desenha um mapa com setas coloridas ligando pessoas, campanhas, empresas e órgãos municipais.",
        },
      ],
    },
    {
      slug: "camara-leis-projetos-em-tramitacao",
      order: 5,
      kicker: "APURAÇÃO 05 · PODER LEGISLATIVO LOCAL",
      attentionBadge: "CÂMARA MUNICIPAL",
      badgeVariant: "accent",
      title: `O que acontece na Câmara? ${kpis.total_leis_aprovadas} leis aprovadas e ${kpis.total_projetos_e_materias.toLocaleString("pt-BR")} propostas em busca aberta`,
      lead:
        "Agora você não precisa navegar em sistemas difíceis: pesquise por assunto — de saúde e transporte a impostos locais — todas as leis e projetos discutidos pelos vereadores.",
      headlineStatLabel: "Normas e matérias indexadas",
      headlineStatValue: `${(kpis.total_leis_aprovadas + kpis.total_projetos_e_materias).toLocaleString("pt-BR")} documentos`,
      readTime: "3 min de leitura",
      officialSourceName: "SAPL · Câmara Municipal de Embu-Guaçu",
      officialSourceUrl:
        latestLaw?.official_verify_url || "https://sapl.embuguacu.sp.leg.br/",
      sampleSha256: latestLaw?.payload_sha256 || latestMatter?.payload_sha256 || "",
      relatedHref: "/camara",
      relatedCta: "Pesquisar Leis e Projetos da Câmara",
      highlights: [
        `${kpis.total_leis_aprovadas} leis ordinárias, complementares e resoluções disponíveis com link direto ao PDF oficial.`,
        `${kpis.total_projetos_e_materias.toLocaleString("pt-BR")} projetos de lei, requerimentos e indicações acompanháveis por palavra-chave.`,
        latestLaw
          ? `Norma mais recente catalogada: ${latestLaw.title} — ${latestLaw.summary.slice(0, 120)}...`
          : "Acompanhe projetos em tramitação e normas já sancionadas na cidade.",
      ],
      sections: [
        {
          heading: "Qual a diferença entre Lei Aprovada, Projeto de Lei, Requerimento e Indicação?",
          body:
            "Na Câmara, cada documento tem um peso diferente. 'Indicação' é apenas uma sugestão que o vereador envia ao prefeito (por exemplo, pedir tapa-buraco em uma rua). 'Requerimento' é um pedido oficial de explicação ou documento que a Prefeitura é obrigada a responder. Já o 'Projeto de Lei' precisa ser votado e, se aprovado e sancionado, vira 'Lei Municipal' que passa a valer para toda a cidade.",
        },
        {
          heading: "Por que acompanhar requerimentos revela fiscalização (ou silêncio)",
          body:
            "Os requerimentos mostram quais vereadores estão pedindo cópias de contratos, listas de espera na saúde ou explicações sobre gastos — e quais matérias seguem paradas há meses na fila de tramitação.",
        },
        {
          heading: "Busque pelo nome do seu bairro ou serviço",
          body:
            "Na nova página 'Leis e Projetos da Câmara', basta digitar palavras simples como 'ônibus', 'saúde', 'escola', 'água', 'Cipó' ou o nome de um vereador para encontrar imediatamente os documentos oficiais e baixar o texto completo.",
        },
      ],
    },
  ];
}


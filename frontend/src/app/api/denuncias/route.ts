import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import {
  detectMagicMime,
  generateProtocolCode,
  redactServerPaths,
  sanitizeUserText,
  sha256Buffer,
  stripJpegSegmentsInMemory,
  stripPngChunksInMemory,
  verifyCleanBuffer,
} from "@/lib/security";
import {
  isSupabaseWhistleblowerConfigured,
  supabaseFindByProtocol,
  supabaseGetStatsAndConfirmed,
  supabaseInsertSubmission,
  supabaseUploadCleanAttachment,
} from "@/lib/supabase-whistleblower";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Rate-limit global em memória (Zero-Log: nunca lê nem armazena IP/User-Agent)
const SUBMISSION_WINDOW_MS = 60_000;
const MAX_SUBMISSIONS_PER_MINUTE = 15;
const recentSubmissionTimestamps: number[] = [];

function checkZeroLogRateLimit(): boolean {
  const now = Date.now();
  while (
    recentSubmissionTimestamps.length > 0 &&
    now - recentSubmissionTimestamps[0] > SUBMISSION_WINDOW_MS
  ) {
    recentSubmissionTimestamps.shift();
  }
  if (recentSubmissionTimestamps.length >= MAX_SUBMISSIONS_PER_MINUTE) {
    return false;
  }
  recentSubmissionTimestamps.push(now);
  return true;
}

const ALLOWED_CATEGORIES = new Set([
  "superfaturamento",
  "conflito_interesses",
  "empresa_fachada",
  "obra_paralisada",
  "irregularidade_licitacao",
  "outros",
]);

function resolveDbFilePath(): string {
  const envPath = process.env.ELOSYS_DB_PATH || process.env.EG_DB_PATH;
  if (envPath) {
    return path.isAbsolute(envPath)
      ? envPath
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), envPath);
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", "database", "embu_guacu.db");
}

function resolveUploadsDir(): string {
  const envDir = process.env.WHISTLEBLOWER_UPLOAD_DIR;
  if (envDir) {
    return path.isAbsolute(envDir)
      ? envDir
      : path.resolve(/*turbopackIgnore: true*/ process.cwd(), envDir);
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", "database", "sanitized_uploads");
}

function resolvePythonScrubber(): { pythonBin: string; scriptPath: string } | null {
  const rootDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..");
  const scriptPath = path.join(/*turbopackIgnore: true*/ rootDir, "backend-etl", "sanitizer", "exif_scrubber.py");
  if (!fs.existsSync(/*turbopackIgnore: true*/ scriptPath)) return null;

  const candidates = [
    ...(process.env.PYTHON_BIN ? [process.env.PYTHON_BIN] : []),
    path.join(/*turbopackIgnore: true*/ rootDir, "backend-etl", ".venv", "Scripts", "python.exe"),
    path.join(/*turbopackIgnore: true*/ rootDir, "backend-etl", ".venv", "bin", "python"),
  ];
  for (const bin of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ bin)) {
      return { pythonBin: bin, scriptPath };
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const protocol = sanitizeUserText(req.nextUrl.searchParams.get("protocol") ?? "", 32);
  const useSupabase = isSupabaseWhistleblowerConfigured();

  if (protocol) {
    if (useSupabase) {
      const sbRow = await supabaseFindByProtocol(protocol);
      if (sbRow) {
        return NextResponse.json(
          { found: true, submission: sbRow },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const row = queryOne<{
      protocol_code: string;
      category: string;
      title: string;
      verification_status: string;
      exif_stripped_verified: number;
      attachment_sha256_clean: string | null;
      submitted_day_utc: string;
    }>(
      `SELECT protocol_code, category, title, verification_status,
              exif_stripped_verified, attachment_sha256_clean, submitted_day_utc
       FROM whistleblower_submissions
       WHERE protocol_code = ?`,
      protocol
    );

    if (!row) {
      return NextResponse.json(
        { found: false, message: "Protocolo não localizado." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      { found: true, submission: row },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (useSupabase) {
    const sbSummary = await supabaseGetStatsAndConfirmed();
    if (sbSummary) {
      return NextResponse.json(
        {
          stats: sbSummary.stats,
          publicConfirmed: sbSummary.publicConfirmed,
          opsec_policy: {
            ip_logging: "disabled",
            user_agent_logging: "disabled",
            exif_gps_scrubbing: "mandatory_before_disk",
            publication_rule: "only_after_official_document_confirmation",
            storage_backend: "supabase_persistent_rls",
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const stats = queryOne<{
    total_received: number;
    pending_verification: number;
    confirmed_official: number;
  }>(
    `SELECT
       COUNT(*) AS total_received,
       COALESCE(SUM(CASE WHEN verification_status = 'PENDENTE_CONFIRMACAO_DOCUMENTAL' THEN 1 ELSE 0 END), 0) AS pending_verification,
       COALESCE(SUM(CASE WHEN verification_status = 'CONFIRMADO_FONTE_OFICIAL' THEN 1 ELSE 0 END), 0) AS confirmed_official
     FROM whistleblower_submissions`
  );

  const publicConfirmed = queryAll<{
    protocol_code: string;
    category: string;
    title: string;
    related_cnpj_or_contract: string | null;
    official_proof_url: string | null;
    submitted_day_utc: string;
  }>(
    `SELECT protocol_code, category, title, related_cnpj_or_contract, official_proof_url, submitted_day_utc
     FROM whistleblower_submissions
     WHERE is_publicly_visible = 1 AND verification_status = 'CONFIRMADO_FONTE_OFICIAL'
     ORDER BY id DESC
     LIMIT 10`
  );

  return NextResponse.json(
    {
      stats: {
        total_received: Number(stats?.total_received ?? 0),
        pending_verification: Number(stats?.pending_verification ?? 0),
        confirmed_official: Number(stats?.confirmed_official ?? 0),
      },
      publicConfirmed,
      opsec_policy: {
        ip_logging: "disabled",
        user_agent_logging: "disabled",
        exif_gps_scrubbing: "mandatory_before_disk",
        publication_rule: "only_after_official_document_confirmation",
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  // OpSec: Nunca lemos nem registramos IP, X-Forwarded-For, User-Agent ou Cookies.
  // Proteção anti-CSRF cross-site (permite mesma origem ou cliente direto sem Origin)
  const secFetchSite = (req.headers.get("sec-fetch-site") || "").toLowerCase();
  if (secFetchSite === "cross-site") {
    return NextResponse.json(
      { ok: false, error: "Envio cross-site bloqueado por política de segurança." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  const contentLengthHeader = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLengthHeader) && contentLengthHeader > 16 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: "Requisição excede o limite de 16 MB." },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!checkZeroLogRateLimit()) {
    return NextResponse.json(
      { error: "Muitos envios simultâneos. Aguarde um minuto e tente novamente." },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } }
    );
  }
  try {
    const contentType = req.headers.get("content-type") || "";
    let category = "outros";
    let title = "";
    let description = "";
    let relatedCnpjOrContract = "";
    let fileBuffer: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      category = sanitizeUserText(form.get("category"), 40) || "outros";
      title = sanitizeUserText(form.get("title"), 160);
      description = sanitizeUserText(form.get("description"), 4000);
      relatedCnpjOrContract = sanitizeUserText(form.get("related_cnpj_or_contract"), 80);

      const fileField = form.get("attachment");
      if (fileField && typeof fileField === "object" && "arrayBuffer" in fileField) {
        const ab = await (fileField as File).arrayBuffer();
        if (ab.byteLength > 0) {
          fileBuffer = Buffer.from(ab);
        }
      }
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      category = sanitizeUserText(body.category, 40) || "outros";
      title = sanitizeUserText(body.title, 160);
      description = sanitizeUserText(body.description, 4000);
      relatedCnpjOrContract = sanitizeUserText(body.related_cnpj_or_contract, 80);
    }

    if (!ALLOWED_CATEGORIES.has(category)) {
      category = "outros";
    }
    if (title.length < 5 || description.length < 15) {
      return NextResponse.json(
        {
          ok: false,
          error: "Informe um título (mín. 5 caracteres) e descrição objetiva (mín. 15 caracteres).",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    let safeFilename: string | null = null;
    let cleanSha256: string | null = null;
    let cleanMime: string | null = null;
    let methodsApplied: string[] = [];

    if (fileBuffer) {
      if (fileBuffer.length > 15 * 1024 * 1024) {
        return NextResponse.json(
          { ok: false, error: "Anexo excede o limite de 15 MB." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const { mime, ext } = detectMagicMime(fileBuffer);
      cleanMime = mime;
      const uploadsDir = resolveUploadsDir();
      fs.mkdirSync(/*turbopackIgnore: true*/ uploadsDir, { recursive: true });

      // 1. Sanitização em memória Node.js (zero gravação bruta)
      let cleanedBuf = fileBuffer;
      if (mime === "image/jpeg") {
        cleanedBuf = stripJpegSegmentsInMemory(fileBuffer);
        methodsApplied.push("node_binary_jpeg_strip");
      } else if (mime === "image/png") {
        cleanedBuf = stripPngChunksInMemory(fileBuffer);
        methodsApplied.push("node_binary_png_strip");
      }

      // 2. Sanitização adicional via Python Pillow + piexif (`exif_scrubber.py`)
      const pyScrubber = resolvePythonScrubber();
      if (pyScrubber) {
        const tmpIn = path.join(os.tmpdir(), `eg_tmp_${crypto.randomBytes(8).toString("hex")}${ext}`);
        try {
          fs.writeFileSync(/*turbopackIgnore: true*/ tmpIn, cleanedBuf);
          const stdout = execFileSync(
            pyScrubber.pythonBin,
            [pyScrubber.scriptPath, "--input", tmpIn, "--output-dir", uploadsDir],
            { encoding: "utf-8", timeout: 15000 }
          );
          const parsed = JSON.parse(stdout.trim()) as {
            saved_filename: string;
            sha256_after: string;
            methods_applied: string[];
          };
          safeFilename = parsed.saved_filename;
          cleanSha256 = parsed.sha256_after;
          methodsApplied = [...methodsApplied, ...(parsed.methods_applied || [])];
        } finally {
          if (fs.existsSync(/*turbopackIgnore: true*/ tmpIn)) {
            fs.unlinkSync(/*turbopackIgnore: true*/ tmpIn);
          }
        }
      } else {
        if (!verifyCleanBuffer(cleanedBuf, mime)) {
          throw new Error("Falha na verificação binária de remoção EXIF/GPS.");
        }
        safeFilename = `sanitized_${crypto.randomBytes(8).toString("hex")}${ext}`;
        cleanSha256 = sha256Buffer(cleanedBuf);
        fs.writeFileSync(
          /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ uploadsDir, safeFilename),
          cleanedBuf
        );
      }
    }

    const protocolCode = generateProtocolCode();
    // Apenas YYYY-MM-DD (sem hora/minuto/segundo) para impedir ataques de correlação temporal de tráfego
    const submittedDayUtc = new Date().toISOString().slice(0, 10);

    let persistedInSupabase = false;
    if (isSupabaseWhistleblowerConfigured()) {
      if (safeFilename && cleanMime) {
        const localSavedPath = path.join(/*turbopackIgnore: true*/ resolveUploadsDir(), safeFilename);
        if (fs.existsSync(/*turbopackIgnore: true*/ localSavedPath)) {
          const cleanBytes = fs.readFileSync(/*turbopackIgnore: true*/ localSavedPath);
          const uploaded = await supabaseUploadCleanAttachment(safeFilename, cleanBytes, cleanMime);
          if (uploaded) {
            methodsApplied.push("supabase_private_storage_upload");
            fs.unlinkSync(/*turbopackIgnore: true*/ localSavedPath);
          }
        }
      }

      persistedInSupabase = await supabaseInsertSubmission({
        protocol_code: protocolCode,
        category,
        title,
        description_sanitized: description,
        related_cnpj_or_contract: relatedCnpjOrContract || null,
        attachment_filename_safe: safeFilename,
        attachment_sha256_clean: cleanSha256,
        submitted_day_utc: submittedDayUtc,
      });
    }

    if (!persistedInSupabase) {
      const dbPath = resolveDbFilePath();
      const writeCon = new DatabaseSync(dbPath, { readOnly: false });
      try {
        writeCon.exec("PRAGMA busy_timeout = 5000;");
        writeCon
          .prepare(
            `INSERT INTO whistleblower_submissions (
               protocol_code, category, title, description_sanitized,
               related_cnpj_or_contract, attachment_filename_safe,
               attachment_sha256_clean, exif_stripped_verified,
               verification_status, is_publicly_visible, submitted_day_utc
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'PENDENTE_CONFIRMACAO_DOCUMENTAL', 0, ?)`
          )
          .run(
            protocolCode,
            category,
            title,
            description,
            relatedCnpjOrContract || null,
            safeFilename,
            cleanSha256,
            submittedDayUtc
          );
      } finally {
        writeCon.close();
      }
    }

    return NextResponse.json(
      {
        ok: true,
        protocol_code: protocolCode,
        verification_status: "PENDENTE_CONFIRMACAO_DOCUMENTAL",
        is_publicly_visible: false,
        exif_stripped_verified: true,
        attachment_sha256_clean: cleanSha256,
        methods_applied: methodsApplied,
        submitted_day_utc: submittedDayUtc,
        notice:
          "Nenhuma denúncia é publicada no portal sem confirmação documental em fonte pública oficial (Diário Oficial, PNCP, TCE-SP ou Transferegov).",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Erro ao processar envio seguro.";
    return NextResponse.json(
      { ok: false, error: redactServerPaths(rawMsg) },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

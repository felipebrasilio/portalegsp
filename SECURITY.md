# Política de Segurança — Portal de Transparência Embu-Guaçu/SP

## Controles Implementados
- **Modo Somente Leitura Público:** todas as consultas do portal executam sobre SQLite com `PRAGMA query_only = ON` e queries 100% parametrizadas.
- **Zero-Log de Visitantes e Denunciantes:** nenhum endereço IP, `X-Forwarded-For`, `User-Agent` ou cookie de rastreamento é armazenado.
- **Expurgo Obrigatório de Metadados (EXIF/GPS):** qualquer imagem ou PDF enviado em `/denuncias` passa por limpeza binária em memória + regravação via Pillow/piexif antes de tocar o disco.
- **Anti-CSRF e Rate-Limit Zero-Log:** envios cross-site (`Sec-Fetch-Site: cross-site`) são bloqueados com HTTP `403` e há limite de taxa em memória (`429 Too Many Requests`) sem registro de IP.
- **Cabeçalhos HTTP Hardened:** `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `upgrade-insecure-requests`), `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `COOP`, `CORP` e `X-Content-Type-Options: nosniff`.
- **Container sem Privilégios:** execução como usuário `node` (UID `1000`, `/usr/sbin/nologin`) com permissões restritivas (`0600`/`0700`/`0500`).
- **Integridade dos Dados Diários (`00h00` BRT):** a atualização automática só publica o banco no repositório se `PRAGMA integrity_check == ok`, `PRAGMA foreign_key_check == 0` e todas as tabelas oficiais passarem no portão de não-regressão.


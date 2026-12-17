# SmartPrint V1 — Phase 4 Windows Print Agent (`apps/print-agent`)

Lightweight Python 3.12+ background application for Windows 10/11 connecting **one** registered USB printer to the SmartPrint NestJS backend via outbound HTTPS.

## Setup Flow (Shopkeeper PC)

1. Install dependencies (Python 3.12+):
   ```powershell
   pip install -r requirements.txt
   ```
2. Pair using a one-time code from `/shopkeeper/printer`:
   ```powershell
   python -m smartprint_agent.cli pair --api-url https://api.example.com/api/v1 --code SP-XXXX-YYYY
   ```
3. Enumerate & select the shop's single Windows printer queue:
   ```powershell
   python -m smartprint_agent.cli list-printers
   python -m smartprint_agent.cli select-printer --name "Canon imageRUNNER 2625i"
   ```
4. Verify connectivity & print a Windows test page:
   ```powershell
   python -m smartprint_agent.cli test-connection
   python -m smartprint_agent.cli print-test-page
   ```
5. Run the outbound worker loop (recommended under a least-privilege Windows service account):
   ```powershell
   python -m smartprint_agent.cli run
   ```

## Security & Reliability Guarantees

- **Outbound HTTPS only** with strict TLS certificate verification (`verify=True`); no inbound ports or router forwarding.
- **Credential protection**: Device credential encrypted at rest using Windows DPAPI (`CryptProtectData`), never stored in plaintext config.
- **Restricted temp files**: Downloaded PDFs use generated UUID filenames in an ACL-restricted folder (`%LOCALAPPDATA%\SmartPrintAgent\tmp`) and are removed after each job and on startup.
- **Duplicate prevention**: Persists minimal pre/post-spooler state locally and never blindly reprints jobs that may have already entered the Windows print spooler.
- **Accurate status**: Reports Windows spooler submission without falsely guaranteeing physical paper output.

## Packaging

```powershell
pip install pyinstaller
pyinstaller smartprint-agent.spec
```

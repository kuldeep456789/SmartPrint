from __future__ import annotations

import argparse
import json
import platform
import sys

from . import __version__
from .agent_runner import PrintAgentRunner
from .api_client import AgentApiClient
from .config import AgentConfig
from .credentials import WindowsDpapiCredentialStore
from .printer_windows import WindowsSpoolerPrinterAdapter
from .security import configure_sanitized_logging, ensure_restricted_temp_dir
from .state_store import LocalAttemptStateStore


def cmd_pair(args: argparse.Namespace) -> int:
    printer = WindowsSpoolerPrinterAdapter()
    selected_queue = args.printer or ""
    if selected_queue and not printer.verify_printer_exists(selected_queue):
        print(f"Warning: Windows printer '{selected_queue}' not currently reachable.")

    client = AgentApiClient(args.api_url)
    try:
        data = client.enroll(
            pairing_code=args.code,
            os_info=f"{platform.system()} {platform.release()}",
            selected_printer_queue=selected_queue or None,
        )
    finally:
        client.close()

    cred_store = WindowsDpapiCredentialStore()
    cred_store.save_credential(data["agentCredential"])

    config = AgentConfig(
        api_base_url=args.api_url.rstrip("/"),
        agent_id=data["agentId"],
        shop_id=data["shopId"],
        printer_id=data["printerId"],
        selected_printer_queue=selected_queue,
        capabilities=data.get("capabilities") or {},
    )
    path = config.save()
    print(
        f"Enrolled agent_id={data['agentId']} for shop={data['shopName']} ({data['printerName']})."
    )
    print(f"Configuration saved to {path}; credential protected via Windows DPAPI.")
    return 0


def cmd_list_printers() -> int:
    printer = WindowsSpoolerPrinterAdapter()
    queues = printer.list_printers()
    if not queues:
        print("No local/connected Windows printers discovered.")
        return 0
    for q in queues:
        print(f"- {q}")
    return 0


def cmd_select_printer(args: argparse.Namespace) -> int:
    printer = WindowsSpoolerPrinterAdapter()
    if not printer.verify_printer_exists(args.name):
        print(f"Error: Printer '{args.name}' not found or offline.", file=sys.stderr)
        return 1
    cfg = AgentConfig.load()
    cfg.selected_printer_queue = args.name
    cfg.save()
    print(f"Selected Windows printer queue: {args.name}")
    return 0


def cmd_test_connection() -> int:
    cfg = AgentConfig.load()
    cred = WindowsDpapiCredentialStore().load_credential()
    if not cred:
        print("Error: Agent credential missing. Re-enroll using a pairing code.", file=sys.stderr)
        return 1
    printer = WindowsSpoolerPrinterAdapter()
    client = AgentApiClient(cfg.api_base_url, cred)
    try:
        online = printer.verify_printer_exists(cfg.selected_printer_queue)
        res = client.heartbeat(
            printer_status="ONLINE" if online else "OFFLINE",
            os_info=f"{platform.system()} {platform.release()}",
            selected_printer_queue=cfg.selected_printer_queue,
        )
        print(f"Heartbeat OK: serverTime={res.get('serverTime')} printerOnline={online}")
        return 0
    finally:
        client.close()


def cmd_print_test_page() -> int:
    cfg = AgentConfig.load()
    printer = WindowsSpoolerPrinterAdapter()
    res = printer.print_test_page(cfg.selected_printer_queue)
    print(res.note)
    return 0


def cmd_diagnostics() -> int:
    cfg = AgentConfig.load()
    printer = WindowsSpoolerPrinterAdapter()
    cred_present = WindowsDpapiCredentialStore().load_credential() is not None
    diag = {
        "agentVersion": __version__,
        "os": f"{platform.system()} {platform.release()}",
        "agentId": cfg.agent_id,
        "shopId": cfg.shop_id,
        "printerId": cfg.printer_id,
        "selectedPrinterQueue": cfg.selected_printer_queue,
        "printerReachable": printer.verify_printer_exists(cfg.selected_printer_queue),
        "credentialProtected": cred_present,
    }
    print(json.dumps(diag, indent=2))
    return 0


def cmd_run() -> int:
    logger = configure_sanitized_logging()
    cfg = AgentConfig.load()
    cred = WindowsDpapiCredentialStore().load_credential()
    if not cred:
        logger.error("Agent credential missing; run 'pair' first.")
        return 1

    temp_dir = ensure_restricted_temp_dir()
    client = AgentApiClient(cfg.api_base_url, cred)
    runner = PrintAgentRunner(
        config=cfg,
        api_client=client,
        printer=WindowsSpoolerPrinterAdapter(),
        state_store=LocalAttemptStateStore(),
        temp_dir=temp_dir,
        logger=logger,
    )
    try:
        logger.info("SmartPrint Agent v%s starting outbound loop", __version__)
        runner.run_forever()
    finally:
        client.close()
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="smartprint-agent",
        description=f"SmartPrint Windows Print Agent v{__version__}",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_pair = sub.add_parser("pair", help="Enroll agent using one-time shopkeeper pairing code")
    p_pair.add_argument("--api-url", required=True, help="HTTPS API base URL (e.g. https://api.smartprint.example/api/v1)")
    p_pair.add_argument("--code", required=True, help="One-time pairing code")
    p_pair.add_argument("--printer", default="", help="Optional Windows printer queue name")

    sub.add_parser("list-printers", help="Enumerate installed Windows printers")

    p_sel = sub.add_parser("select-printer", help="Select the single Windows printer queue")
    p_sel.add_argument("--name", required=True, help="Exact Windows printer queue name")

    sub.add_parser("test-connection", help="Send outbound heartbeat and verify printer queue")
    sub.add_parser("print-test-page", help="Send a Windows test page to the selected printer")
    sub.add_parser("diagnostics", help="Print sanitized local diagnostics (no secrets)")
    sub.add_parser("run", help="Run outbound polling and print worker loop")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "pair":
        return cmd_pair(args)
    if args.command == "list-printers":
        return cmd_list_printers()
    if args.command == "select-printer":
        return cmd_select_printer(args)
    if args.command == "test-connection":
        return cmd_test_connection()
    if args.command == "print-test-page":
        return cmd_print_test_page()
    if args.command == "diagnostics":
        return cmd_diagnostics()
    if args.command == "run":
        return cmd_run()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

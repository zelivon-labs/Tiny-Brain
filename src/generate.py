# Tiny Brain command-line interactive chat & agent shell.
#
# Usage:
#   python -m src.generate                       # Interactive color streaming chat shell
#   python -m src.generate --prompt "calc 25*4"   # One-shot command-line query
#   python -m src.generate --no-knowledge        # Autoregressive neural model only

import argparse
import os
import sys
import time

from src.inference import Answer, Engine

# Enable ANSI escape sequences on Windows terminals
if sys.platform == "win32":
    os.system("color")

# ANSI Color Codes
CYAN = "\033[96m"
GREEN = "\033[92m"
YELLOW = "\033[93m"
CORAL = "\033[38;5;209m"
DIM = "\033[90m"
BOLD = "\033[1m"
RESET = "\033[0m"


def print_banner(engine: Engine):
    n_params = engine.info.get("parameters", 2553060)
    n_pairs = len(engine.knowledge.pairs)
    status = "Online" if engine.model_loaded else "Degraded (Knowledge-Only)"
    
    print(f"\n{CORAL}{BOLD}╔════════════════════════════════════════════════════════════════╗{RESET}")
    print(f"{CORAL}{BOLD}║             TINY BRAIN - AUTONOMOUS AGENT SHELL                ║{RESET}")
    print(f"{CORAL}{BOLD}╚════════════════════════════════════════════════════════════════╝{RESET}")
    print(f" {DIM}• Parameters:{RESET} {BOLD}{n_params:,}{RESET}  {DIM}• Knowledge:{RESET} {BOLD}{n_pairs:,} Q&A pairs{RESET}  {DIM}• Status:{RESET} {GREEN}{status}{RESET}")
    print(f" {DIM}• Zero External APIs  • Commands: {BOLD}/clear{RESET}{DIM}, {BOLD}/status{RESET}{DIM}, {BOLD}/help{RESET}{DIM}, {BOLD}exit{RESET}\n")


def print_help():
    print(f"\n{BOLD}Available Commands & Agent Capabilities:{RESET}")
    print(f"  {CYAN}Ask any question{RESET}  : e.g. 'What is Docker?', 'Explain backpropagation'")
    print(f"  {CYAN}Multi-turn follow{RESET} : e.g. ask 'What is Python?' then 'Who created it?'")
    print(f"  {CYAN}Calculator tool{RESET}  : e.g. 'calc 25 * 4', '15% of 850', 'sqrt(144) + 10'")
    print(f"  {CYAN}Converter tool{RESET}   : e.g. 'convert 10 km to miles', '16 gb in mb', '100 c to f'")
    print(f"  {CYAN}DateTime tool{RESET}    : e.g. 'what time is it', 'what day is today', 'time in utc'")
    print(f"  {CYAN}System info tool{RESET} : e.g. 'system status', 'model parameters'")
    print(f"  {CYAN}/clear{RESET}           : Reset conversation session memory")
    print(f"  {CYAN}/status{RESET}          : Show model, memory, and engine health")
    print(f"  {CYAN}/help{RESET}            : Show this guide")
    print(f"  {CYAN}exit / quit{RESET}      : Exit the shell\n")


def main(argv=None):
    p = argparse.ArgumentParser(description="Interactive Agent Shell for Tiny Brain")
    p.add_argument("--prompt", type=str, help="Ask one question and exit immediately")
    p.add_argument("--checkpoint", type=str, help="Path to weights file (default checkpoints/best_model.pt)")
    p.add_argument("--max_tokens", type=int, default=200, help="Max characters to generate")
    p.add_argument("--temperature", type=float, default=0.0, help="0 = most likely answer, higher = more varied")
    p.add_argument("--top_k", type=int, default=None, help="Sample from the k most likely characters")
    p.add_argument("--no-knowledge", action="store_true", help="Skip the knowledge base and use only the neural model")
    p.add_argument("--allow-generated", action="store_true",
                   help="When no curated answer matches, show neural model's text instead of fallback")
    args = p.parse_args(argv)

    engine = Engine(checkpoint_path=args.checkpoint)

    # One-shot mode
    if args.prompt:
        a = engine.answer(args.prompt, args.max_tokens, args.temperature, args.top_k,
                          not args.no_knowledge, args.allow_generated)
        badge = f" {YELLOW}[Tool: {a.tool_used}]{RESET}" if a.tool_used else f" {DIM}[{a.source}]{RESET}"
        print(f"{BOLD}Tiny Brain{RESET}{badge}: {a.completion}")
        return 0

    # Interactive Shell mode
    print_banner(engine)
    history = []

    while True:
        try:
            prompt = input(f"{CYAN}{BOLD}You > {RESET}").strip()
        except (EOFError, KeyboardInterrupt):
            print(f"\n{DIM}Goodbye!{RESET}")
            break

        if not prompt:
            continue

        cmd = prompt.lower()
        if cmd in {"quit", "exit", "q"}:
            print(f"{DIM}Goodbye!{RESET}")
            break

        if cmd == "/clear":
            history.clear()
            print(f"{GREEN}[OK] Conversation context cleared.{RESET}\n")
            continue

        if cmd == "/status":
            n_params = engine.info.get("parameters", 2553060)
            n_pairs = len(engine.knowledge.pairs)
            turns = len(history) // 2
            print(f"\n{BOLD}Engine Status:{RESET}")
            print(f"  • Parameters        : {n_params:,}")
            print(f"  • Knowledge entries : {n_pairs:,} pairs (19 files)")
            print(f"  • Active turns      : {turns} (in memory)")
            print(f"  • Device            : CPU\n")
            continue

        if cmd == "/help":
            print_help()
            continue

        # Run streaming inference
        print(f"{CORAL}{BOLD}Tiny Brain{RESET} ", end="", flush=True)
        final_answer = None
        first_chunk = True

        for item in engine.stream(prompt, args.max_tokens, args.temperature, args.top_k,
                                  not args.no_knowledge, args.allow_generated, history=history):
            if isinstance(item, Answer):
                final_answer = item
            else:
                if first_chunk:
                    print(f"> ", end="", flush=True)
                    first_chunk = False
                print(item, end="", flush=True)

        if final_answer:
            # If tool was used, announce it
            if final_answer.tool_used:
                tool_names = {
                    "calc": "Calculator",
                    "convert": "Unit Converter",
                    "datetime": "Clock & Calendar",
                    "system": "System Diagnostics",
                }
                tool_name = tool_names.get(final_answer.tool_used, final_answer.tool_used.capitalize())
                print(f"\r{CORAL}{BOLD}Tiny Brain{RESET} {YELLOW}[Tool: {tool_name}]{RESET} > {final_answer.completion}", end="")

            print(f" {DIM}({final_answer.latency_ms:.1f}ms){RESET}")


            # Update rolling context window (last 6 items = 3 turns)
            history.append({"role": "user", "content": prompt})
            history.append({"role": "assistant", "content": final_answer.completion})
            if len(history) > 16:  # 8 turns: enough for a follow-up chain to keep its topic
                history = history[-16:]

        print()

    return 0


if __name__ == "__main__":
    sys.exit(main())

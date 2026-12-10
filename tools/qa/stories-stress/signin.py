"""Signs the simulator app in as the seeded QA viewer (local stack only).

The password comes from .state/creds.json (written by seed.mjs) and is typed
through idb; it is never printed or logged.
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import simdrive as sd  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


async def main(udid: str) -> None:
    creds = json.load(open(os.path.join(HERE, ".state", "creds.json")))
    async with sd.Driver(udid) as d:
        for _ in range(20):
            if await d.find(uid="login-email"):
                break
            if await d.find(uid="highlight-viewer") or await d.find(label="Your rating"):
                print("already signed in")
                return
            await asyncio.sleep(1)
        email = await d.find(uid="login-email")
        if not email:
            raise SystemExit("login screen not found")
        await d.tap_el(email)
        await d.text(creds["email"])
        await d.tap_el(await d.find(uid="login-password"))
        await d.text(creds["password"])
        await d.tap_el(await d.find(uid="login-submit"))
        for _ in range(30):
            await asyncio.sleep(1)
            # The iOS "Save Password?" sheet.
            if await d.find(label="Your rating"):
                # The iOS "Save Password?" sheet is outside the app's AX tree:
                # tap its "Not Now" (left button) by position; a no-op when absent.
                await asyncio.sleep(1.5)
                await d.tap(123, 535)
                print("signed in")
                return
        raise SystemExit("sign-in did not reach a tab root")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else sd.booted_udid()))

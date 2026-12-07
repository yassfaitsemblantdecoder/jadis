#!/usr/bin/env python3
"""Exercise the assembled constellation and legal pages on a loopback server."""

import argparse
import re
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def check(origin):
    directory_calls = []
    errors = []
    official_hosts = {"data.education.gouv.fr", "data.enseignementsup-recherche.gouv.fr"}
    fixture = {
        "identifiant_de_l_etablissement": "0000001A", "nom_etablissement": "École témoin",
        "nom_commune": "Commune fictive", "code_postal": "00000", "type_etablissement": "Ecole",
    }

    def intercept(route):
        if route.request.url.startswith(origin + "/"):
            return route.continue_()
        url = urlsplit(route.request.url)
        if url.hostname not in official_hosts:
            errors.append("Unexpected destination: " + str(url.hostname))
            return route.abort()
        directory_calls.append(url.hostname)
        rows = [fixture] if "fr-en-annuaire-education" in url.path else []
        route.fulfill(json={"results": rows}, headers={"Access-Control-Allow-Origin": "*"})

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, service_workers="block")
        page = context.new_page()
        page.route("**/*", intercept)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda message: errors.append(message.text)
                if "Content Security Policy" in message.text else None)
        assert page.goto(origin + "/").ok
        graph = page.locator("#graph")
        expect(graph.locator(".node")).to_have_count(10)
        expect(page.locator("#detail")).to_contain_text("6 correspondances")
        page.locator("#search").fill("Lilas")
        expect(page.locator("#schools button")).to_have_count(1)
        assert not directory_calls, "Local filter contacted an external directory"
        page.locator("#search").fill("")

        graph.get_by_role("button", name="École des Tilleuls", exact=True).focus()
        page.keyboard.press("Enter")
        expect(page.locator("#detail h2")).to_have_text("École des Tilleuls")
        expect(page.locator("#schools").get_by_role("button", name="École des Tilleuls")).to_have_attribute("aria-pressed", "true")
        page.locator("#detail").get_by_role("button", name=re.compile("CM2 A.*")).click()
        page.get_by_role("button", name="Rejoindre cette classe", exact=True).click()
        expect(graph.get_by_text("Moi", exact=True)).to_be_visible()
        page.get_by_role("button", name="Quitter la classe", exact=True).click()
        expect(graph.get_by_text("Moi", exact=True)).to_have_count(0)
        page.get_by_role("button", name="Vue générale").click()
        expect(graph.locator(".node")).to_have_count(10)

        page.get_by_text("Annuaire national", exact=True).click()
        page.locator("#directory-query").fill("École témoin")
        assert not directory_calls, "Directory lookup started before submission"
        page.locator("#official-search").click()
        expect(page.locator("#directory-results")).to_contain_text("École témoin")
        assert directory_calls, "Explicit directory lookup did not run"
        page.locator("#directory-results").get_by_role("button").click()
        expect(page.locator("#detail h2")).to_have_text("École témoin")

        for width in (320, 390, 768):
            page.set_viewport_size({"width": width, "height": 844})
            page.goto(origin + "/")
            expect(graph.locator(".node")).to_have_count(10)
            assert page.evaluate("document.documentElement.scrollWidth") == width, width

        page.get_by_role("link", name="Conditions d’utilisation").click()
        expect(page.get_by_role("heading", name="Conditions d’utilisation")).to_be_visible()
        expect(page.locator(".legal-status")).to_contain_text("Projet de texte")
        page.get_by_role("link", name="Confidentialité et données personnelles").click()
        expect(page.get_by_role("heading", name=re.compile("confidentialit", re.I)).first).to_be_visible()
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    options = parser.parse_args()
    base = urlsplit(options.origin)
    if base.scheme != "http" or base.hostname not in {"127.0.0.1", "localhost"} or base.path not in ("", "/") \
            or base.username is not None or base.query or base.fragment:
        parser.error("Use a loopback HTTP origin.")
    check(f"http://{base.netloc}")
    print("Chromium demo checks passed (map, local and directory search, class, mobile and legal pages).")

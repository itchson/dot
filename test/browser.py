import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def setup(page, path):
    page.goto(Path(path).resolve().as_uri())
    page.wait_for_function("document.fonts.status==='loaded'")
    return page


exe = os.getenv("DOT_TEST_BROWSER")

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=exe,
        headless=True,
        args=["--use-angle=swiftshader"] if "cpu" in sys.argv else ["--enable-gpu"],
    )
    test = setup(b.new_page(viewport={"width": 1240, "height": 880}), "work/test.html")
    errors = []
    test.on("pageerror", lambda e: errors.append(str(e)))
    test.wait_for_function("stage.renderer.info.render.frame>=3")
    test.evaluate("stage.renderer.setAnimationLoop(null)")
    f = test.evaluate("()=>{stage.render(.016);const {x,y,radius}=stage.flight;return [x,y,radius]}")
    x, y, r = f

    def render(count=10):
        test.evaluate("(n)=>{for(let i=0;i<n;i++)stage.render(1/60)}", count)

    # Real Chromium pointer capture and keyboard events.
    test.evaluate("""() => {
        window.menus = []
        window.addEventListener('contextmenu', e => menus.push(e.defaultPrevented))
    }""")
    test.mouse.move(x + 0.74 * r, y)
    test.keyboard.down("Shift")
    test.mouse.down(button="right")
    assert test.locator("canvas").evaluate("e=>getComputedStyle(e).cursor") == "grabbing"
    test.mouse.move(x + 1.45 * r, y - 0.11 * r, steps=8)
    render(14)
    test.mouse.up(button="right")
    assert test.locator("canvas").evaluate("e=>getComputedStyle(e).cursor") != "grabbing"
    render()
    assert test.evaluate("stage.dot.body.handles.length") == 1
    print(
        "gesture and sound",
        test.evaluate(
            "()=>[stage.sound.enabled,stage.sound.context?.state,stage.dot.measure(),stage.sound.buffers&&Object.keys(stage.sound.buffers).length]"
        ),
    )
    assert test.evaluate("stage.sound.context.state") == "running"
    assert test.evaluate("Object.keys(stage.sound.buffers).length") == 30
    test.keyboard.up("Shift")
    render(15)
    assert test.evaluate("stage.dot.body.handles.length===0&&stage.flight.vx===0")
    test.mouse.move(x, y)
    test.mouse.down(button="right")
    test.mouse.move(x - 175, y + 46)
    render()
    test.mouse.up(button="right")
    assert test.evaluate("stage.flight.vx<0&&stage.flight.vy>0")
    test.keyboard.press("r")
    test.keyboard.press("m")
    assert test.evaluate("!stage.sound.enabled")
    test.keyboard.press("m")
    assert test.evaluate("stage.sound.enabled")
    test.keyboard.press("4")
    assert test.evaluate("stage.motion.mode===3")
    test.keyboard.press("a")
    assert test.evaluate("stage.motion.mode===4")
    test.keyboard.press("s")
    assert test.evaluate("stage.motion.turning")
    render(16)
    test.mouse.click(x, y, button="right")
    assert test.locator("dialog[aria-labelledby=guide]").is_visible()
    # Windows dispatches contextmenu after pointerup and can target the new dialog.
    assert test.evaluate("menus.length > 0 && menus.every(Boolean)")
    test.mouse.click(x, y, button="right")
    assert test.evaluate("menus.at(-1) === false")
    test.keyboard.press("Escape")
    assert not test.locator("dialog[aria-labelledby=guide]").is_visible()
    test.mouse.move(x, y)
    test.mouse.down(button="right")
    button = test.locator("#desktop").bounding_box()
    test.mouse.move(button["x"] + 20, button["y"] + 20, steps=4)
    test.mouse.up(button="right")
    assert test.evaluate("menus.at(-1) === true")
    assert not test.locator("dialog[open]").count()
    test.keyboard.press("r")
    # Losing focus cancels all motion loops and captures.
    test.keyboard.down("Shift")
    test.mouse.move(x, y)
    test.mouse.down(button="right")
    test.mouse.move(x + 80, y + 50)
    render(3)
    test.evaluate("window.dispatchEvent(new Event('blur'))")
    assert test.evaluate(
        "!stage.input.active&&!stage.dot.body.handles.length&&!stage.sound.rub&&!stage.sound.vowel"
    )
    test.mouse.up(button="right")
    test.keyboard.up("Shift")
    test.close()
    for w, h, mob in [(1280, 720, False), (390, 844, True), (320, 560, True), (850, 385, True)]:
        page = b.new_page(viewport={"width": w, "height": h}, has_touch=mob, is_mobile=mob)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "request",
            lambda r: errors.append("unexpected connection") if r.url.startswith("http") else None,
        )
        setup(page, "Dot.html")
        assert page.evaluate('!window.stage && document.querySelector("#error").hidden')
        page.wait_for_timeout(400)
        page.screenshot(path=f"work/web{w}.png")
        assert page.evaluate(
            """() => [...document.querySelectorAll('nav button,.moods button')].every(b=>{const r=b.getBoundingClientRect();return r.right<=innerWidth+.1 && r.left>=-.1;})"""
        )
        page.locator("#desktop").click()
        assert page.locator("#download").is_visible()
        assert (
            page.locator("#download .primary").get_attribute("href")
            == "https://github.com/itchson/dot/releases/latest/download/Desktop-Dot-Companion-x64.zip"
        )
        page.locator("#download .dismiss").click()
        assert not page.locator("#download").is_visible()
        page.locator("#sound").click()
        assert page.locator("#sound").get_attribute("aria-pressed") == "false"
        page.locator("#help").click()
        assert page.locator("dialog[aria-labelledby=guide]").is_visible()
        page.locator("#close").click()
        page.locator(".moods button").nth(2).click()
        page.wait_for_function(
            'document.querySelectorAll(".moods button")[2].getAttribute("aria-pressed")==="true"'
        )
        if mob:
            assert page.locator("#pin").is_visible()
            page.locator("#pin").tap()
            assert page.locator("#pin").get_attribute("aria-pressed") == "true"
        else:
            page.keyboard.press("f")
            page.wait_for_function(
                "document.fullscreenElement && document.body.classList.contains('clean')"
            )
            assert not page.locator("header").is_visible() and not page.locator("footer").is_visible()
            page.mouse.click(28, 260)
            assert page.locator("header").is_visible()
            page.mouse.click(28, 260)
            assert not page.locator("header").is_visible()
            page.keyboard.press("f")
            page.wait_for_function(
                "!document.fullscreenElement && !document.body.classList.contains('clean')"
            )
            with page.expect_download(timeout=15000) as info:
                page.locator("#camera").click()
            print("saved PNG bytes", info.value.path().stat().st_size)
        page.close()
        print("OK", w, h)
    assert not errors, errors
    b.close()

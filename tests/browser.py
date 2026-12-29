"""Optional end-to-end check against a running local studio, using Python Playwright."""
import json
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8830/'
ROOT = Path(__file__).resolve().parents[1]


def smoke(page, out):
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('response', lambda res: errors.append(res.url) if res.status >= 400 else None)
    page.goto(URL)
    page.wait_for_selector('body[data-ready=ok]')

    def download(kind):
        with page.expect_download() as result:
            page.click('#export')
            page.click('[data-save=' + kind + ']')
        path = out / ('title.' + kind)
        result.value.save_as(path)
        return path

    def engine():
        page.click('#engine')
        page.wait_for_selector('#replayEngine:enabled', timeout=30000)
        page.click('#replayEngine')
        frame = page.frame_locator('#game iframe')
        value = frame.locator('body').evaluate('''() => {
          const {title:t, cc}=window.ccStudio;
          return [cc.VERSION, t.text, t.layout.angle, t.stats.unique, t.family];
        }''')
        assert value[0] == '3.8.8' and value[1] == page.input_value('#text') and value[3] > 0, value
        page.click('#close')
        return value

    assert page.locator('#templates button').count() == 8
    page.click('#ai')
    page.wait_for_selector('#aiDialog[open]')
    for tab in ['cli', 'mcp', 'skill']:
        page.click(f'[data-ai="{tab}"]')
        assert 'cocos-text-studio' in page.locator('#aiCode').inner_text()
    page.keyboard.press('Escape')
    assert not page.is_visible('#aiDialog')
    with page.expect_download() as result:
        page.click('a[download][href$="CurvedSingleText.zip"]')
    with ZipFile(result.value.path()) as z:
        assert len(z.namelist()) == 5
        for name in ['CurvedSingleText.ts', 'GlyphAtlas.ts', 'ArcLayout.ts']:
            assert z.read(name) == (ROOT / 'example/assets/scripts/curved-text' / name).read_bytes()
    assert page.input_value('#text') == 'LEVEL UP!'
    if page.is_visible('#engine'):
        assert engine()[2] == 38
        print('Creator bridge passed')
    page.click('#mode [data-mode=radius]')
    page.click('#mode [data-mode=angle]')
    assert page.input_value('#angle') == '38'
    rect = page.locator('#art').bounding_box()
    x, y = rect['x'] + rect['width']*.45, rect['y'] + rect['height']*.45
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x+23, y-11)
    page.mouse.up()
    assert page.is_visible('#glyphControls') and int(page.input_value('#x')) > 0
    page.click('#reset')
    page.click('[data-slot="2"]')
    page.fill('#text', '星 星!!')
    page.click('#tabs [data-panel=layout]')
    page.click('#mode [data-mode=radius]')
    page.click('#invert')
    page.click('#guide')
    page.click('#tabs [data-panel=letters]')
    page.click('#glyphs [data-index="2"]')
    page.locator('#scale').evaluate("el=>{el.value=125; el.dispatchEvent(new Event('input'))}")
    page.locator('#tint').evaluate("el=>{el.value='#ff7755'; el.dispatchEvent(new Event('input'))}")
    config_path = download('json')
    data = json.loads(config_path.read_text())
    assert data['glyphs']['2'] == {'scale': 1.25, 'tint': '#ff7755'}
    assert data['config']['radius'] < 0
    page.click('#reset')
    page.set_input_files('#jsonFile', config_path)
    page.wait_for_function("document.querySelector('#text').value === '星 星!!'")
    ts = download('ts').read_text()
    assert json.loads(ts.split(' = ', 1)[1].split(' as const;')[0]) == data
    page.set_input_files('#jsonFile', {'name': 'invalid.json', 'mimeType': 'application/json', 'buffer': b'{}'})
    page.wait_for_function("document.querySelector('#notice').textContent.includes('格式')")
    assert page.input_value('#text') == '星 星!!'
    image_path = download('png')
    assert image_path.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
    page.set_input_files('#picture', image_path)
    page.wait_for_selector('#upload[aria-pressed=true]')
    pixels = page.evaluate('''async () => {
        const src = document.querySelector('#scenery').style.backgroundImage.split('"')[1];
        const img=new Image(); img.src=src; await img.decode();
        const canvas=document.createElement('canvas'); canvas.width=img.width; canvas.height=img.height;
        const c=canvas.getContext('2d'); c.drawImage(img,0,0);
        const rgba=c.getImageData(0,0,img.width,img.height).data;
        return [rgba[3],rgba.some((v,i)=>i%4===3 && v===255)];
    }''')
    assert pixels == [0, True], pixels
    page.set_input_files('#fontFile', ROOT / 'web/fonts/fredoka.ttf')
    page.wait_for_function("document.querySelector('#family').selectedOptions[0].text.includes('本地')")
    if page.is_visible('#engine'):
        assert 'fredoka' in engine()[-1]
    page.click('[data-slot="0"]')
    page.click('#flat')
    assert json.loads(download('json').read_text())['config']['angle'] == 0
    page.click('#flat')
    page.click('[data-panel=motion]')
    for name in ('type', 'wave', 'together', 'pop'):
        page.select_option('#animation', name)
        page.locator('#time').evaluate("el=>{el.value=500; el.dispatchEvent(new Event('input'))}")
        assert page.input_value('#time') == '500'
    page.click('#replay')
    page.wait_for_function("document.querySelector('#time').value==='1000'")
    page.set_viewport_size({'width': 390, 'height': 844})
    assert page.evaluate('document.body.scrollWidth === 390')
    assert page.locator('#templates').bounding_box()['width'] > 330
    page.click('[data-slot="1"]')
    assert page.input_value('#text') == 'Perfect!'
    assert not errors, errors
    print('Presets, animation, fonts, backgrounds, downloads, JSON import and mobile layout passed')


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
        try:
            smoke(browser.new_page(viewport={'width': 1390, 'height': 860}), Path(tmp))
        finally:
            browser.close()

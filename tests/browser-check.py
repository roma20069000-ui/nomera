import asyncio, json, os, sys,base64,re
from pathlib import Path
from playwright.async_api import async_playwright
ROOT=Path('/mnt/data/nomera-project')
HTML=(ROOT/'index.html').read_text()
HTML = re.sub(r'<script defer[^>]*></script>', '', HTML)
HTML = re.sub(r'<link[^>]*>', '', HTML)
CSS=(ROOT/'styles.css').read_text()
JS=(ROOT/'app.js').read_text()
for short in ['template-background.png','number-3544.png','name-original.png']:
    path=ROOT/'assets'/short
    JS=JS.replace('assets/'+short, 'data:image/png;base64,'+base64.b64encode(path.read_bytes()).decode())

async def page_init(browser, dims):
    page=await browser.new_page(viewport=dims, accept_downloads=True)
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(HTML,wait_until='domcontentloaded')
    await page.add_style_tag(content=CSS)
    await page.add_script_tag(content=(ROOT/'vendor'/'jszip.min.js').read_text())
    await page.add_script_tag(content=JS)
    await page.evaluate("window.dispatchEvent(new Event('DOMContentLoaded'))")
    await page.wait_for_timeout(500)
    return page,errors

async def test():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox','--disable-dev-shm-usage','--disable-web-security'])
        page,errors=await page_init(browser, {'width':1366,'height':1000})
        print('Title',await page.title(), 'Canvas pixel',await page.evaluate("document.querySelector('#previewCanvas').getContext('2d').getImageData(44,100,1,1).data.toString()"))
        await page.screenshot(path='/mnt/data/nomera-project/tests/desktop.png', full_page=True)
        print('TABLE',await page.locator('#entriesBody tr').count())
        async with page.expect_download(timeout=60000) as di:
            await page.locator('#downloadMain').click()
        d=await di.value
        print('single download',d.suggested_filename)
        await d.save_as('/mnt/data/nomera-project/tests/export-original.png')
        async with page.expect_download(timeout=60000) as di:
            await page.locator('#downloadA4').click()
        d=await di.value
        print('A4 download',d.suggested_filename)
        await d.save_as('/mnt/data/nomera-project/tests/export-A4.png')
        await page.locator('#batchTab').click()
        await page.locator('#fileInput').set_input_files('/mnt/data/nomera-project/examples/spisok-uchastnikov.csv')
        await page.wait_for_timeout(300)
        print('TABLE after upload',await page.locator('#entriesBody tr').count(), 'count',await page.locator('#rowsCount').inner_text())
        async with page.expect_download(timeout=60000) as di:
            await page.locator('#downloadMain').click()
        d=await di.value
        print('ZIP download',d.suggested_filename)
        await d.save_as('/mnt/data/nomera-project/tests/export-batch.zip')
        await page.locator('#sizePreset').select_option('custom')
        await page.locator('#customWidth').fill('120')
        await page.locator('#customUnit').select_option('mm')
        print('custom size',await page.locator('#outputDimension').inner_text())
        async with page.expect_download(timeout=60000) as di:
            await page.locator('#downloadMain').click()
        d=await di.value
        await d.save_as('/mnt/data/nomera-project/tests/export-custom-batch.zip')
        await page.locator('#clearRows').click()
        await page.locator('#fileInput').set_input_files('/mnt/data/nomera-project/tests/import-test.xlsx')
        await page.wait_for_timeout(200)
        print('XLSX rows',await page.locator('#entriesBody tr').count(),'values',await page.locator('#entriesBody tr:nth-child(1) input').evaluate_all('(xs)=>xs.map(x=>x.value)'))
        await page.locator('#printLayout').select_option('one')
        async with page.expect_popup(timeout=12000) as popupwait:
            await page.locator('#printBtn').click()
        popup=await popupwait.value
        await popup.wait_for_timeout(700)
        print('Print popup generated',await popup.locator('img').count(),'layout',await page.locator('#printLayout').input_value())
        await popup.close()
        print('JS errors:', errors)
        mobile,merr=await page_init(browser, {'width':375,'height':812})
        await mobile.screenshot(path='/mnt/data/nomera-project/tests/mobile.png', full_page=True)
        print('Mobile page scroll width', await mobile.evaluate('document.documentElement.scrollWidth'), 'viewport',await mobile.evaluate('window.innerWidth'), 'errors',merr)
        await browser.close()

asyncio.run(test())

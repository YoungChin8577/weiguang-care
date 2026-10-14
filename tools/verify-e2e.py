# -*- coding: utf-8 -*-
"""
微光同行 · 胶质瘤护理台 —— 端到端验收脚本

验证三件事：
  1. 应用能正常加载与渲染（无 JS 错误）
  2. 单文件版与源码版行为一致
  3. 备份 JSON 能真正导入并落库、渲染出数据

依赖：Python + Playwright（本机在 hermes venv 中）
运行：
  python tools/verify-e2e.py                 # 测源码版（需先起 server.js）
  python tools/verify-e2e.py --file          # 测 dist 单文件版（file:// 协议）

注意：截图输出到 backups/verify/（该目录含隐私，已被 .gitignore 排除）
"""
import argparse
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BACKUP = ROOT / "backups" / "微光同行备份-2026-09-23.json"
OUT = ROOT / "backups" / "verify"
SERVER_URL = "http://127.0.0.1:8765/"
SINGLE_FILE = ROOT / "dist" / "微光同行-胶友护理台(单文件版).html"

# 受限环境下 Chromium 需关闭自带沙箱才能启动；优先复用 Playwright 已缓存的 chromium
_CHROME = Path.home() / "AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe"


def launch_browser(p):
    kw = {"args": ["--no-sandbox", "--disable-dev-shm-usage"]}
    if _CHROME.exists():
        kw["executable_path"] = str(_CHROME)
    return p.chromium.launch(**kw)


def mask(s):
    """姓名脱敏，避免明文出现在日志"""
    if not s:
        return "(空)"
    return s[0] + "**"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", action="store_true", help="改测 dist 单文件版（file:// 协议）")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    target = SINGLE_FILE.as_uri() if args.file else SERVER_URL
    mode = "单文件版(file://)" if args.file else "源码版(http://127.0.0.1:8765)"

    if not BACKUP.exists():
        print("!! 找不到备份文件:", BACKUP)
        return 2

    data = json.loads(BACKUP.read_text(encoding="utf-8"))
    exp = {
        "meds": len(data.get("meds", [])),
        "timeline": len(data.get("timeline", [])),
        "costs": len(data.get("costs", [])),
        "schedule": len(data.get("schedule", [])),
        "name": (data.get("patient") or {}).get("name", ""),
    }

    errors = []
    fails = []

    def check(label, ok, detail=""):
        print(("  [OK]   " if ok else "  [FAIL] ") + label + ("  " + detail if detail else ""))
        if not ok:
            fails.append(label)

    print("=" * 62)
    print("验收模式:", mode)
    print("目标:", target)
    print("备份期望: 用药%d 时间线%d 花费%d 日程%d 患者%s"
          % (exp["meds"], exp["timeline"], exp["costs"], exp["schedule"], mask(exp["name"])))
    print("=" * 62)

    with sync_playwright() as p:
        browser = launch_browser(p)
        page = browser.new_page(viewport={"width": 430, "height": 920})
        page.on("pageerror", lambda e: errors.append("pageerror: %s" % e))
        page.on("console", lambda m: errors.append("console.error: %s" % m.text) if m.type == "error" else None)

        # ---- 1. 加载 ----
        print("\n[1] 加载与渲染")
        page.goto(target, wait_until="load")
        page.wait_for_timeout(1800)
        check("页面标题正确", "微光同行" in page.title(), page.title())
        check("底部导航 5 个 Tab", page.locator("nav#tabbar .tab").count() == 5,
              "实际 %d" % page.locator("nav#tabbar .tab").count())
        check("主视图已渲染", len(page.inner_text("main").strip()) > 10)
        page.screenshot(path=str(OUT / ("1-初始-%s.png" % ("file" if args.file else "http"))))

        # 首次加载可能自动弹出引导/提示，记录内容并关闭，否则会挡住后续点击
        if page.locator("#modal-root.on").count():
            modal_txt = page.inner_text("#modal-root").strip().replace("\n", " | ")
            print("  [提示] 首次加载自动弹出对话框:")
            print("         " + modal_txt[:220])
            page.screenshot(path=str(OUT / "0-首启弹窗.png"))
            closer = page.locator('#modal-root [data-act="modalClose"]')
            if closer.count():
                closer.first.click()
                page.wait_for_timeout(600)
                check("弹窗可正常关闭", page.locator("#modal-root.on").count() == 0)
            else:
                check("弹窗可正常关闭", False, "未找到关闭按钮")
        else:
            print("  [提示] 首次加载无自动弹窗")

        # ---- 2. 导入 ----
        print("\n[2] 导入备份")
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(700)
        check("「我的」页出现导入入口", page.locator('[data-act="impJson"]').count() == 1)

        try:
            with page.expect_file_chooser(timeout=6000) as fc_info:
                page.click('[data-act="impJson"]')
            fc_info.value.set_files(str(BACKUP))
            page.wait_for_timeout(1200)
            check("文件选择器被正常唤起（动态 input 可用）", True)
        except Exception as e:
            check("文件选择器被正常唤起（动态 input 可用）", False, str(e)[:90])

        if page.locator("#cfOk").count():
            check("弹出覆盖确认框", True)
            page.screenshot(path=str(OUT / "2-确认框.png"))
            page.click("#cfOk")
            page.wait_for_timeout(2000)
        else:
            check("弹出覆盖确认框", False, "未出现 #cfOk（可能已被拦下）")

        # ---- 3. 落库核对 ----
        print("\n[3] 数据落库核对（直接读 IndexedDB）")
        got = page.evaluate("""async () => {
          const db = await new Promise((res, rej) => {
            const r = indexedDB.open('weiguang-care', 1);
            r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
          });
          const s = await new Promise((res, rej) => {
            const r = db.transaction('kv').objectStore('kv').get('state');
            r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
          });
          return {
            meds: (s.meds || []).length, timeline: (s.timeline || []).length,
            costs: (s.costs || []).length, schedule: (s.schedule || []).length,
            name: (s.patient && s.patient.name) || ''
          };
        }""")
        for k in ("meds", "timeline", "costs", "schedule"):
            check("%s 条数一致" % k, got[k] == exp[k], "库内 %s / 期望 %s" % (got[k], exp[k]))
        check("患者姓名一致", got["name"] == exp["name"], "库内 %s" % mask(got["name"]))

        # ---- 3b. 今日页渲染核对 ----
        print("\n[3b] 导入后今日页渲染")
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(1100)
        tbody = page.inner_text("body")
        if exp["name"]:
            check("今日页出现患者姓名", exp["name"] in tbody)
        check("今日页非空", len(tbody.strip()) > 60)
        page.screenshot(path=str(OUT / "3-导入后今日页.png"), full_page=True)

        # ---- 4. 底部导航逐 tab 校验（曾经漏检过「记录」死链，故列为必测） ----
        print("\n[4] 底部 5 个 tab 逐个校验")
        # 期望：(tab 的 data-view, 顶栏标题应含的字样, 正文应出现的字样)
        TABS = [
            ("today", "微光同行护理台", "快速记录"),
            ("records", "记录", "治疗阶段"),
            ("patient", "患者端", "患者"),
            ("knowledge", "照护知识库", "知识"),
            ("settings", "我的", "备份"),
        ]
        for view, want_title, want_body in TABS:
            page.click('[data-act="tab"][data-view="%s"]' % view)
            page.wait_for_timeout(800)
            # 判据必须是「顶栏标题 + 高亮 tab」，不能只看 hash：
            # 路由缺失时 hash 仍会变成 #/<view>，但页面被静默回退，只看 hash 会误判为通过
            got_title = page.inner_text("#topTitle")
            got_active = page.evaluate(
                "() => { const e=[...document.querySelectorAll('#tabbar .tab')].find(x=>x.classList.contains('on')); return e?e.dataset.view:'(无)'; }")
            body = page.inner_text("main")
            ok = (got_active == view) and (want_title in got_title) and (want_body in body)
            detail = "高亮=%s 标题=%s" % (got_active, got_title)
            check("tab「%s」进入正确页面" % view, ok, detail if ok else detail + " ← 疑似死链/回退")
        page.screenshot(path=str(OUT / "4-记录页.png"), full_page=True)

        # ---- 5. 三个曾为空的模块：可达性 + 入口可用性 ----
        print("\n[5] 检查记录 / 症状记录 / 治疗阶段 可达性")
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(800)
        # 九宫格 8 个入口全部应弹出表单或正确跳转（「记症状」曾因 Actions.symNew 缺失而点击无反应）
        GRID = [("qaLab", "化验血象"), ("qaVitals", "体温血压"), ("qaSymptom", "记症状"),
                ("qaCost", "记花费"), ("qaVisit", "门诊/住院"), ("qaMemo", "备忘"), ("qaFile", "拍照存档")]
        for act, name in GRID:
            page.click('[data-act="tab"][data-view="today"]')
            page.wait_for_timeout(500)
            if page.locator('.qgrid [data-act="%s"]' % act).count() == 0:
                check("九宫格「%s」存在" % name, False, "未找到该入口")
                continue
            page.click('.qgrid [data-act="%s"]' % act)
            page.wait_for_timeout(900)
            responded = page.evaluate("() => !!document.querySelector('#modal-root.on')")
            check("九宫格「%s」点击有响应" % name, responded,
                  "" if responded else "点击后未弹出任何层（Action 可能未定义）")
            page.evaluate("() => { try { closeModal(); } catch(e){} }")
            page.wait_for_timeout(400)
        # 治疗阶段：至少有一条 1 步内路径（记录页首屏 或 首页提示）
        page.click('[data-act="tab"][data-view="records"]')
        page.wait_for_timeout(800)
        reach = page.locator('[data-act="goto"][data-view="phases"], [data-act="phPresets"], [data-act="phNew"]').count()
        check("「记录」页首屏有治疗阶段入口", reach > 0, "找到 %d 个" % reach)

        # ---- 7. 标签管理（「我的 → 标签管理」，V1.8 迁移入口 + 多模块标签） ----
        print("\n[7] 标签管理：入口位置 / 多模块子项 / 增改删")
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(900)
        stext_all = page.inner_text("main")
        check("「我的」有「标签管理」入口", page.locator('[data-act="goto"][data-view="tags"]').count() >= 1

              , "找到 %d 个" % page.locator('[data-act="goto"][data-view="tags"]').count())
        check("入口副标题列出各类标签计数", "药品标签" in stext_all)

        page.click('[data-act="goto"][data-view="tags"]')
        page.wait_for_timeout(900)
        check("进入「标签管理」页", "标签管理" in page.inner_text("#topTitle"))
        ktext = page.inner_text("main")
        # 各模块子项齐备
        for want in ("药品标签", "花费分类", "子费用类型", "资料库分类", "检查记录类型", "备忘分组"):
            check("子项「%s」存在" % want, want in ktext)
        n_sub = page.locator('[data-act="goto"][data-view^="tags/"]').count()
        check("子项均为可点子项", n_sub >= 6, "找到 %d 个" % n_sub)

        # 药品标签：默认6个 + 自定义增改删
        page.click('[data-act="goto"][data-view="tags/medTags"]')
        page.wait_for_timeout(800)
        mtext = page.inner_text("main")
        for want in ("鸡尾酒-保健品", "鸡尾酒-药品", "化疗药物", "基础病药物", "辅助治疗药物", "癫痫药物"):
            check("药品标签「%s」存在" % want, want in mtext)
        page.fill("#tagNewName", "测试标签")
        page.click('[data-act="tagAdd"]')
        page.wait_for_timeout(700)
        check("可新增标签", "测试标签" in page.inner_text("main"))
        page.locator("#main .item").filter(has_text="测试标签").locator('[data-act="tagRen"]').first.click()
        page.wait_for_timeout(900)
        page.fill('#fform [name="name"]', "测试标签2")
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(900)
        check("可改名标签", "测试标签2" in page.inner_text("main"))
        page.locator("#main .item").filter(has_text="测试标签2").locator('[data-act="tagDel"]').first.click()
        page.wait_for_timeout(700)
        if page.locator("#cfOk").count():
            page.click("#cfOk")
            page.wait_for_timeout(900)
            check("可删除标签", "测试标签2" not in page.inner_text("main"))
        else:
            check("可删除标签", False, "未弹出删除确认框")

        # 名称型标签：改名必须级联到已用该分类的记录（花费分类是 name 引用）
        # 删除后仍停留在子页，先回标签管理首页再进另一子项
        page.evaluate("() => { location.hash = '#/tags'; }")
        page.wait_for_timeout(800)
        page.click('[data-act="goto"][data-view="tags/costCats"]')
        page.wait_for_timeout(800)
        check("进入花费分类标签页", "花费分类" in page.inner_text("#topTitle"), page.inner_text("#topTitle"))
        check("标签可调整顺序（↑↓ 存在）", page.locator('[data-act="tagMove"]').count() >= 1,
              "找到 %d 个顺序按钮" % page.locator('[data-act="tagMove"]').count())

        before_cat = page.evaluate("""async () => {
          const db = await new Promise(r => { const q = indexedDB.open('weiguang-care',1); q.onsuccess=()=>r(q.result); });
          const s = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess=()=>r(q.result); });
          return (s.costs || []).filter(c => c.cat === '护工费').length;
        }""")
        page.locator("#main .item").filter(has_text="护工费").first.locator('[data-act="tagRen"]').click()
        page.wait_for_timeout(900)
        page.fill('#fform [name="name"]', "护工费X")
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(1200)
        casc = page.evaluate("""async () => {
          const db = await new Promise(r => { const q = indexedDB.open('weiguang-care',1); q.onsuccess=()=>r(q.result); });
          const s = await new Promise(r => { const q = db.transaction('kv').objectStore('kv').get('state'); q.onsuccess=()=>r(q.result); });
          return { neu: (s.costs || []).filter(c => c.cat === '护工费X').length,
                   alt: (s.costs || []).filter(c => c.cat === '护工费').length,
                   dict: (s.costCats || []).map(t => t.name) };
        }""")
        check("名称型标签改名级联到已用记录",
              casc["neu"] == before_cat and casc["alt"] == 0 and "护工费X" in casc["dict"] and "护工费" not in casc["dict"],
              "改名后 新名%d 条 / 旧名%d 条 / 字典含新名=%s 含旧名=%s"
              % (casc["neu"], casc["alt"], "护工费X" in casc["dict"], "护工费" in casc["dict"]))

        # ---- 7b. 药品列表不再有标签管理入口（避免入口随标签增多被挤出屏幕） ----
        page.click('[data-act="tab"][data-view="records"]')
        page.wait_for_timeout(700)
        page.click('[data-act="goto"][data-view="meds"]')
        page.wait_for_timeout(900)
        check("用药页仍可筛选标签", page.locator('[data-act="medTagFilter"]').count() >= 7)
        check("用药页已移除标签管理入口", page.locator('[data-act="medTags"]').count() == 0)

        # ---- 7d. 标签条换行显示（V1.11）：横向滑动 + 隐藏滚动条会把标签"藏起来"筛不到 ----
        print("\n[7d] 标签条换行显示（末尾标签不再被藏起来）")
        BAR = """(key) => {
          const box = document.querySelector('[data-chipbar="%s"]');
          if (!box) return {found:false};
          const chips = [...box.children].filter(k => k.classList.contains('chip') && !k.classList.contains('chip-toggle'));
          const vis = chips.filter(k => k.offsetWidth > 0);
          const cw = box.clientWidth;
          return {found:true, chips:chips.length, visible:vis.length,
            overflowX: box.scrollWidth > cw + 1, rows:[...new Set(vis.map(k => k.offsetTop))].length,
            beyond: vis.filter(k => k.offsetLeft + k.offsetWidth > cw + 1).map(k => k.innerText.trim())};
        }"""
        mb = page.evaluate(BAR % "meds.tags")
        check("药品标签条存在且标签齐全", mb["found"] and mb["chips"] >= 7, str(mb))
        check("药品标签条无横向溢出（改为换行）", not mb["overflowX"], "scrollWidth 超出去就是没换行")
        check("药品标签全部在容器内可见", not mb["beyond"], "被挤出容器: %s" % mb["beyond"])
        # 末尾标签确实可点、可筛（V1.10 及以前它在屏幕外，点不到）
        last_tag = page.locator('[data-chipbar="meds.tags"] .chip:not(.chip-toggle)').last
        last_txt = last_tag.inner_text().strip()
        last_tag.click()
        page.wait_for_timeout(800)
        on_txt = page.locator('[data-chipbar="meds.tags"] .chip.on').inner_text().strip()
        check("末尾标签可点击并生效筛选", on_txt == last_txt, "选中=%s 期望=%s" % (on_txt, last_txt))
        page.locator('[data-chipbar="meds.tags"] .chip').first.click()   # 回到「全部」
        page.wait_for_timeout(700)

        # 趋势追踪的指标条：临时注入化验数据（只改内存不落库），验完即还原
        page.evaluate("""() => {
          const keys = ['WBC','NEUT','NEUT_PCT','LYM','RBC','HGB','HCT','PLT','ALT','AST','CREA','BUN','GLU','K','NA','CA','CRP','TBIL','ALB'];
          const base = {WBC:4.2,NEUT:2.1,NEUT_PCT:55,LYM:1.5,RBC:4.1,HGB:120,HCT:38,PLT:180,ALT:30,AST:28,CREA:70,BUN:5,GLU:5,K:4,NA:141,CA:2.3,CRP:3,TBIL:12,ALB:44};
          window.__probeLabs = S.labs;
          S.labs = [0,14,28,42,56,70].map((d, i) => {
            const items = {};
            keys.forEach((k, j) => { items[k] = Math.round(base[k] * (1 + 0.06 * Math.sin(i + j)) * 100) / 100; });
            const dt = new Date(Date.now() - (70 - d) * 864e5);
            return {id:'probe'+i, date:dt.toISOString().slice(0,10), time:'09:00', type:'血常规', items, note:'', images:[], phaseId:'', source:'manual'};
          });
          location.hash = '#/labs'; render();
        }""")
        page.wait_for_timeout(1000)
        lb = page.evaluate(BAR % "labs.trend")
        check("趋势追踪指标条存在", lb.get("found") and lb.get("chips") >= 6, str(lb))
        check("趋势指标条无横向溢出（改为换行）", lb.get("found") and not lb["overflowX"], str(lb))
        check("趋势指标全部在容器内可见", lb.get("found") and not lb["beyond"], "被挤出容器: %s" % lb.get("beyond"))
        check("指标条未超出 3 行（超行会自动折叠）", lb.get("found") and lb["rows"] <= 3, str(lb))
        page.screenshot(path=str(OUT / "7-标签条换行.png"))

        # 标签多到超行时必须折叠，且「展开全部」可点开全部标签
        page.evaluate("""() => {
          S.medTags = (S.medTags || []).concat(Array.from({length:14}, (_, i) => ({id:'x'+i, name:'自建标签'+(i+1)+'号'})));
          location.hash = '#/meds'; render();
        }""")
        page.wait_for_timeout(900)
        many = page.evaluate(BAR % "meds.tags")
        check("标签超 3 行时自动折叠", many["visible"] < many["chips"], str(many))
        check("折叠后仍有标签可见", many["visible"] > 0, str(many))
        check("折叠时给出「展开全部」按钮",
              page.locator('[data-chipbar="meds.tags"] .chip-toggle').count() == 1
              and "展开" in page.locator('[data-chipbar="meds.tags"] .chip-toggle').inner_text())
        page.locator('[data-chipbar="meds.tags"] .chip-toggle').click()
        page.wait_for_timeout(600)
        expd = page.evaluate(BAR % "meds.tags")
        check("点「展开全部」后所有标签可见", expd["visible"] == expd["chips"], str(expd))
        check("展开后按钮变为「收起」",
              "收起" in page.locator('[data-chipbar="meds.tags"] .chip-toggle').inner_text())
        page.screenshot(path=str(OUT / "7b-标签折叠展开.png"))
        # 还原内存数据（未 save，不落库）
        page.evaluate("""() => {
          S.medTags = S.medTags.filter(t => !t.id.startsWith('x'));
          S.labs = window.__probeLabs || [];
          location.hash = '#/today'; render();
        }""")
        page.wait_for_timeout(700)
        check("化验数据已还原（未污染导入数据）", page.evaluate("() => S.labs.length") == 0,
              "labs=%d" % page.evaluate("() => S.labs.length"))

        # ---- 7c. 各模块表单的下拉确实取自定义标签字典（改名前后的项目都要在） ----
        print("\n[7c] 各模块表单使用自定义标签字典")
        # 花费分类改名后，表单下拉应出现新名字
        page.evaluate("() => { location.hash='#/costs'; }")
        page.wait_for_timeout(900)
        page.click('[data-act="costNew"]')
        page.wait_for_timeout(800)
        copts = page.locator('#fform [name="cat"] option').all_text_contents()
        check("花费表单下拉含改名后的标签", "护工费X" in copts, "共 %d 项" % len(copts))
        check("花费表单下拉含花费分类字典全部项", len(copts) >= 14, "共 %d 项" % len(copts))
        page.evaluate("() => { try { closeModal(); } catch(e){} }")
        page.wait_for_timeout(400)

        # 子费用类型 / 资料库分类 / 检查记录类型 也应来自字典
        page.evaluate("() => { location.hash='#/files'; }")
        page.wait_for_timeout(900)
        page.click('[data-act="fileNew"]')
        page.wait_for_timeout(800)
        fopts = page.locator('#fform [name="kind"] option').all_text_contents()
        check("资料库表单分类来自字典", len(fopts) >= 7, "共 %d 项" % len(fopts))
        page.evaluate("() => { try { closeModal(); } catch(e){} }")
        page.wait_for_timeout(400)

        page.evaluate("() => { location.hash='#/labs'; }")
        page.wait_for_timeout(900)
        page.click('[data-act="labNew"]')
        page.wait_for_timeout(900)
        lopts = page.locator('#fform [name="type"] option').all_text_contents()
        check("检查记录表单类型来自字典", len(lopts) >= 4, "共 %d 项" % len(lopts))
        page.evaluate("() => { try { closeModal(); } catch(e){} }")
        page.wait_for_timeout(400)

        page.evaluate("() => { location.hash='#/memos'; }")
        page.wait_for_timeout(900)
        page.click('[data-act="memoNew"]')
        page.wait_for_timeout(800)
        gph = page.locator('#fform [name="group"]')
        check("备忘录分组提示取自字典", gph.count() == 1, "找到分组输入框 %d 个" % gph.count())
        page.evaluate("() => { try { closeModal(); } catch(e){} }")

        # ---- 8. 版本标识 ----
        print("\n[8] 版本标识（发群分发时用于辨认版本）")
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(900)
        stext = page.inner_text("main")
        m = re.search(r"V\d+\.\d+", stext)
        check("「我的」页显示版本号", bool(m), m.group(0) if m else "未找到 Vx.y")
        check("品牌名已统一为「胶友护理台」", "胶友护理台" in stext and "胶质瘤患者护理台" not in stext)
        page.screenshot(path=str(OUT / "5-关于页版本.png"))

        # ---- 9. 药品管理（V1.10）：改名 / 新增入口 / 「停用」与「暂停使用」合并 ----
        # 用受控测试药品，不依赖备份里的真实药品；结束时删除，保持数据干净
        print("\n[9] 药品管理：「停用」与「暂停使用」合并")
        page.evaluate("() => { location.hash='#/today'; }")
        page.wait_for_timeout(1000)
        check("首页九宫格入口为「药品管理」",
              page.locator('.qgrid [data-act="gotoMeds"]').count() == 1
              and "药品管理" in page.locator('.qgrid [data-act="gotoMeds"]').inner_text())
        page.evaluate("() => { location.hash='#/meds'; }")
        page.wait_for_timeout(1000)
        check("顶栏标题为「药品管理」", "药品管理" in page.inner_text("#topTitle"), page.inner_text("#topTitle"))
        check("药品管理页不再显示今日打卡", "今日打卡" not in page.inner_text("main"))
        n_new = page.locator('[data-act="medNew"]').count()
        check("药品管理页有新增药品入口", n_new >= 1, "找到 %d 个" % n_new)

        page.click('[data-act="medNew"]')
        page.wait_for_timeout(700)
        page.click('[data-act="medCustom"]')
        page.wait_for_timeout(900)
        check("新增表单「用法 / 周期模式」含「暂停使用」选项",
              any("暂停使用" in t for t in page.locator('#fform [name="mode"] option').all_text_contents()))
        page.fill('#fform [name="name"]', '暂停测试药')
        page.fill('#fform [name="stockQty"]', '2')
        page.select_option('#fform [name="stockMode"]', 'auto')
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(1000)
        check("可新增测试药品", "暂停测试药" in page.inner_text("main"))

        def probe():
            return page.evaluate("""() => {
              const m = S.meds.find(x => x.name === '暂停测试药') || {};
              return {
                active: m.active,
                qty: m.stock ? m.stock.qty : null,
                inPlan: todayMedPlan().some(x => x.m.name === '暂停测试药'),
                stocked: medStockAlerts().some(a => a.text.indexOf('暂停测试药') > -1)
              };
            }""")

        before = probe()
        check("新增后：进入今日打卡", before["inPlan"] is True, str(before))
        check("新增后：触发余量备药预警", before["stocked"] is True, str(before))

        # (a) 走详情页「停用」按钮：应自动等同「暂停使用」，并移入「已停用」列表
        page.locator('#main [data-act="medDetail"]').filter(has_text="暂停测试药").first.click()
        page.wait_for_timeout(900)
        page.click('[data-act="medToggle"]')
        page.wait_for_timeout(1200)
        after = probe()
        page.screenshot(path=str(OUT / "6-停用后药品管理页.png"), full_page=True)
        check("点「停用」后 active=false", after["active"] is False, str(after))
        check("点「停用」后移入「已停用 / 暂停使用」列表", "已停用" in page.inner_text("main"))
        check("点「停用」后不再进打卡", after["inPlan"] is False, str(after))
        check("点「停用」后不再催备药（不计消耗）", after["stocked"] is False, str(after))
        check("点「停用」后余量不变", after["qty"] == before["qty"], "%s -> %s" % (before["qty"], after["qty"]))

        # (b) 已停用药品再编辑：模式须回显为「暂停使用」，原样保存后仍保持停用
        page.locator('#main [data-act="medDetail"]').filter(has_text="暂停测试药").first.click()
        page.wait_for_timeout(900)
        page.click('[data-act="medEdit"]')
        page.wait_for_timeout(900)
        _mv = page.eval_on_selector('#fform [name="mode"]', "el => el.value")
        check("已停用药品在「用法 / 周期模式」中回显为「暂停使用」", _mv == 'pause', _mv)
        check("暂停态显示说明提示", page.locator('#medPauseTip').count() == 1)
        check("暂停时隐藏与暂停无关的周期字段",
              page.locator('#fform [name="cycStart"]').count() == 1
              and not page.locator('#fform [name="cycStart"]').is_visible())
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(1200)
        check("不改模式直接保存仍保持停用", probe()["active"] is False, str(probe()))

        # (c) 恢复：把模式改回原模式 → 回到在用列表并重新进入打卡
        page.locator('#main [data-act="medDetail"]').filter(has_text="暂停测试药").first.click()
        page.wait_for_timeout(900)
        page.click('[data-act="medEdit"]')
        page.wait_for_timeout(900)
        page.select_option('#fform [name="mode"]', 'fixed')
        page.wait_for_timeout(400)
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(1200)
        restored = probe()
        check("把模式改回后自动恢复使用（回到在用、重新进入打卡）",
              restored["active"] is not False and restored["inPlan"] is True, str(restored))
        page.evaluate("() => { location.hash='#/today'; }")
        page.wait_for_timeout(1000)
        check("恢复后今日用药重新出现该药", "暂停测试药" in page.inner_text("main"))

        # 清理测试数据
        page.evaluate("() => { location.hash='#/meds'; }")
        page.wait_for_timeout(900)
        page.locator('#main [data-act="medDetail"]').filter(has_text="暂停测试药").first.click()
        page.wait_for_timeout(900)
        page.click('[data-act="medDel"]')
        page.wait_for_timeout(700)
        if page.locator("#cfOk").count():
            page.click("#cfOk")
            page.wait_for_timeout(1000)
        check("测试药品已清理", "暂停测试药" not in page.inner_text("main"))
        check("清理后药品数回到备份期望", page.evaluate("() => S.meds.length") == exp["meds"],
              "库内 %d / 期望 %d" % (page.evaluate("() => S.meds.length"), exp["meds"]))

        browser.close()

    # ---- 汇总 ----
    print("\n" + "=" * 62)
    if errors:
        print("JS 错误 %d 条:" % len(errors))
        for e in errors[:8]:
            print("   -", e[:160])
    else:
        print("JS 错误: 无")
    print("截图目录:", OUT)
    if fails:
        print("结果: 失败 %d 项 -> %s" % (len(fails), fails))
        return 1
    print("结果: 全部通过 ✓")
    return 0


if __name__ == "__main__":
    sys.exit(main())

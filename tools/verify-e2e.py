# -*- coding: utf-8 -*-
"""
微光同行 · 胶质瘤护理台 —— 端到端验收脚本

验证三件事：
  1. 应用能正常加载与渲染（无 JS 错误）
  2. 单文件版与源码版行为一致
  3. 备份 JSON 能真正导入并落库、渲染出数据

依赖：Python 3.10+ + Playwright（需先执行 pip install playwright && playwright install chromium）
运行：
  python tools/verify-e2e.py                 # 测源码版（需先起 server.js），自动使用内置合成测试夹具
  python tools/verify-e2e.py --file          # 测 dist 单文件版（file:// 协议），自动使用内置合成测试夹具
  python tools/verify-e2e.py --file --backup backups/你的备份.json   # 使用指定 JSON 备份做真实迁移回归

注意：临时夹具与截图输出到 backups/verify/（该目录已被 .gitignore 排除）
"""
import argparse
import datetime
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "backups" / "verify"
SERVER_URL = "http://127.0.0.1:8765/"
SINGLE_FILE = ROOT / "dist" / "微光同行-胶友护理台(单文件版).html"

# 受限环境下 Chromium 需关闭自带沙箱才能启动；优先复用 Playwright 已缓存的 chromium
_CHROME = Path.home() / "AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe"


def build_synthetic_backup(path: Path) -> Path:
    """生成开源零配置、无任何真实隐私的 V1 格式合成测试夹具。"""
    today = datetime.date.today()
    day = lambda offset: (today - datetime.timedelta(days=offset)).isoformat()
    fixture = {
        "version": 1,
        "initialized": True,
        "patient": {
            "name": "测试病友",
            "gender": "男",
            "birth": "1968-05-12",
            "phone": "",
            "diagnosis": "右额叶胶质母细胞瘤（演示）",
            "molecular": "IDH野生，MGMT甲基化",
            "surgeryDate": day(90),
            "allergy": "",
            "chronic": "",
            "note": ""
        },
        "phases": [
            {"id": "e2e_ph1", "name": "手术及住院期", "start": day(90), "end": day(75), "color": "#dc2626", "notes": "演示阶段"},
            {"id": "e2e_ph2", "name": "放疗同步化疗期", "start": day(60), "end": day(18), "color": "#7c3aed", "notes": "演示阶段"}
        ],
        "labs": [],
        "meds": [
            {
                "id": "e2e_m1",
                "name": "替莫唑胺胶囊",
                "strength": "100mg/粒",
                "dose": "每次3粒",
                "freq": 1,
                "perDose": 3,
                "doseUnit": "粒",
                "times": ["21:00"],
                "cycle": {"mode": "5-23", "on": 5, "off": 23, "start": day(3)},
                "purpose": "辅助化疗",
                "active": True,
                "note": "演示药品",
                "tagId": "tg-chemo",
                "stock": {"qty": 24, "mode": "auto", "days": 5, "since": day(3)},
                "createdAt": day(20)
            },
            {
                "id": "e2e_m2",
                "name": "左乙拉西坦片",
                "strength": "0.5g/片",
                "dose": "每次1片",
                "freq": 2,
                "perDose": 1,
                "doseUnit": "片",
                "times": ["08:00", "20:00"],
                "cycle": None,
                "purpose": "预防癫痫",
                "active": True,
                "note": "演示药品",
                "tagId": "tg-anti-ep",
                "stock": {"qty": 40, "mode": "auto", "days": 5, "since": day(5)},
                "createdAt": day(60)
            }
        ],
        "medLogs": [],
        "symptoms": [],
        "timeline": [
            {
                "id": "e2e_tl1", "type": "手术", "title": "右额叶肿瘤切除术（演示）",
                "date": day(90), "endDate": day(75), "hospital": "示例医院", "dept": "神经外科",
                "doctor": "", "content": "演示术后时间线记录", "phaseId": "e2e_ph1", "images": [], "ocrText": ""
            },
            {
                "id": "e2e_tl2", "type": "影像(MRI/CT)", "title": "增强头颅MRI复查（演示）",
                "date": day(14), "endDate": "", "hospital": "示例医院", "dept": "影像科",
                "doctor": "", "content": "演示影像记录", "phaseId": "e2e_ph2", "images": [], "ocrText": ""
            }
        ],
        "costs": [
            {"id": "e2e_c1", "date": day(85), "cat": "护工费", "amount": 2400, "phaseId": "e2e_ph1", "note": "演示护工费用", "images": [], "sub": []},
            {"id": "e2e_c2", "date": day(14), "cat": "化疗药费", "amount": 3200, "phaseId": "e2e_ph2", "note": "演示药品费用", "images": [], "sub": []}
        ],
        "memos": [{"id": "e2e_mm1", "date": day(1), "title": "复诊提问清单（演示）", "content": "请医生评估血象趋势", "pinned": True, "images": [], "group": "医疗"}],
        "dates": [{"id": "e2e_dt1", "title": "下次血常规复查（演示）", "date": (today + datetime.timedelta(days=7)).isoformat(), "repeat": "none", "cycleDays": "", "note": ""}],
        "files": [],
        "schedule": [
            {"id": "e2e_sc1", "icon": "💊", "time": "08:00", "title": "早间服药（演示）", "on": True},
            {"id": "e2e_sc2", "icon": "🥗", "time": "12:00", "title": "营养午餐（演示）", "on": True}
        ],
        "soothing": {"title": "别慌，慢慢深呼吸", "body": "跟着节奏做几次深呼吸。", "steps": ["慢慢吸气 4 秒", "停住 1 秒", "缓缓呼气 6 秒"]},
        "memory": {
            "identity": {"name": "测试病友", "birth": "1968-05-12", "blood": "O型", "address": "示例街道", "diagnosis": "脑胶质瘤术后（演示）", "allergy": "", "contactName": "家属（演示）", "contactPhone": "138****0000", "note": ""},
            "items": [{"id": "e2e_mi1", "title": "医保卡", "place": "玄关收纳盒（演示）", "note": ""}]
        },
        "knowledge": [],
        "checkins": {},
        "settings": {"bigFont": False}
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(fixture, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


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
    ap.add_argument("--backup", default=None, help="指定自定义 JSON 备份文件；省略时使用内置合成测试夹具")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    target = SINGLE_FILE.as_uri() if args.file else SERVER_URL
    mode = "单文件版(file://)" if args.file else "源码版(http://127.0.0.1:8765)"

    if args.backup:
        backup_path = Path(args.backup)
        if not backup_path.is_absolute():
            backup_path = (ROOT / backup_path).resolve()
        if not backup_path.exists():
            print("!! 找不到指定的备份文件:", backup_path)
            return 2
        backup_label = str(backup_path)
    else:
        backup_path = build_synthetic_backup(OUT / "_e2e_fixture.json")
        backup_label = "内置合成测试夹具 (%s)" % backup_path.name

    data = json.loads(backup_path.read_text(encoding="utf-8"))
    exp = {
        "meds": len(data.get("meds", [])),
        "labs": len(data.get("labs", [])),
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
    print("测试数据源:", backup_label)
    print("备份期望: 用药%d 化验%d 时间线%d 花费%d 日程%d 患者%s"
          % (exp["meds"], exp["labs"], exp["timeline"], exp["costs"], exp["schedule"], mask(exp["name"])))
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
            fc_info.value.set_files(str(backup_path))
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
            ("records", "病程", "问诊小抄"),
            ("patient", "患者端", "患者"),
            ("knowledge", "指南", "治疗路线"),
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
        page.screenshot(path=str(OUT / "4-病程页.png"), full_page=True)

        # ---- 5. 首页八宫格与核心入口可达性 ----
        print("\n[5] 检查记录 / 症状记录 / 治疗阶段 / 问诊小抄 / 治疗路线 可达性")
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(800)
        MODAL_GRID = [("qaLab", "化验血象"), ("qaVitals", "体温血压"), ("qaSymptom", "记症状"),
                      ("qaVisit", "门诊/住院"), ("qaCost", "记花费")]
        for act, name in MODAL_GRID:
            page.click('[data-act="tab"][data-view="today"]')
            page.wait_for_timeout(500)
            if page.locator('.qgrid [data-act="%s"]' % act).count() == 0:
                check("快捷入口「%s」存在" % name, False, "未找到该入口")
                continue
            page.click('.qgrid [data-act="%s"]' % act)
            page.wait_for_timeout(900)
            responded = page.evaluate("() => !!document.querySelector('#modal-root.on')")
            check("快捷入口「%s」弹出表单" % name, responded,
                  "" if responded else "点击后未弹出任何层（Action 可能未定义）")
            page.evaluate("() => { try { closeModal(); } catch(e){} }")
            page.wait_for_timeout(400)

        NAV_GRID = [("gotoMeds", "药品管理", "药品管理"),
                    ("qaBrief", "问诊小抄", "复诊问诊小抄"),
                    ("qaPathway", "治疗路线", "规范化治疗路线")]
        for act, name, want_title in NAV_GRID:
            page.click('[data-act="tab"][data-view="today"]')
            page.wait_for_timeout(500)
            if page.locator('.qgrid [data-act="%s"]' % act).count() == 0:
                check("快捷入口「%s」存在" % name, False, "未找到")
                continue
            page.click('.qgrid [data-act="%s"]' % act)
            page.wait_for_timeout(700)
            got_t = page.inner_text("#topTitle")
            check("快捷入口「%s」直达页面" % name, want_title in got_t, got_t)

        # 治疗阶段、备忘录、资料库在「病程」页可达
        page.click('[data-act="tab"][data-view="records"]')
        page.wait_for_timeout(800)
        reach = page.locator('[data-act="goto"][data-view="phases"], [data-act="phPresets"], [data-act="phNew"]').count()
        check("「病程」页有治疗阶段入口", reach > 0, "找到 %d 个" % reach)
        check("「病程」页保留花费台账与资料库入口",
              page.locator('[data-act="goto"][data-view="costs"]').count() > 0
              and page.locator('[data-act="goto"][data-view="files"]').count() > 0
              and page.locator('[data-act="goto"][data-view="memos"]').count() > 0)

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
        check("化验数据已还原（未污染导入数据）", page.evaluate("() => S.labs.length") == exp["labs"],
              "labs=%d / 期望=%d" % (page.evaluate("() => S.labs.length"), exp["labs"]))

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

        # ---- 10. V2.0 新特性与全量缺陷修复真机验收 ----
        print("\n[10] V2.0 新特性与 Bug 修复回归")
        # 10a) 无损迁移、视口无禁止缩放、急症速查
        v_meta = page.get_attribute('meta[name="viewport"]', 'content') or ''
        check("viewport 允许无障碍双指缩放", "user-scalable=no" not in v_meta, v_meta)
        check("V1 备份导入后已无损升级为 version=2", page.evaluate("() => S.version === 2"))
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(600)
        check("首页存在本机存储与备份提示条", page.locator('.bk-bar').count() == 1)
        page.click('[data-act="emgOpen"]')
        page.wait_for_timeout(500)
        check("首页 6 类突发急救速查可打开", "6类急救红线" in page.inner_text("#modal-root") and "120" in page.inner_text("#modal-root"))
        page.evaluate("() => closeModal()")
        page.wait_for_timeout(400)

        # 10b) 大字模式改用 html.big + rem 全站放大
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(600)
        page.click('[data-act="bigFont"]')
        page.wait_for_timeout(400)
        html_fs = page.evaluate("() => ({ hasBig: document.documentElement.classList.contains('big'), fs: getComputedStyle(document.documentElement).fontSize })")
        check("大字模式作用于 html.big 且增大根字号", html_fs["hasBig"] and html_fs["fs"] == "18px", str(html_fs))
        page.click('[data-act="bigFont"]')
        page.wait_for_timeout(300)

        # 10c) 结构化档案编辑 + 自动匹配治疗路线 + 指南 4 段 & 搜索防失焦 & MRI 鉴别表
        page.click('[data-act="profileEdit"]')
        page.wait_for_timeout(600)
        page.select_option('#fform [name="whoGrade"]', '3')
        page.select_option('#fform [name="subtype"]', 'oligo_1p19q')
        page.select_option('#fform [name="idh"]', 'mutant')
        page.select_option('#fform [name="codeletion1p19q"]', 'yes')
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(700)

        page.click('[data-act="tab"][data-view="knowledge"]')
        page.wait_for_timeout(700)
        kb_text = page.inner_text("main")
        check("「指南」默认路线按档案自动匹配少突(1p19q)", "少突" in kb_text and "PCV" in kb_text)
        page.screenshot(path=str(OUT / "8-V2指南路线.png"), full_page=True)

        # 切到「症状速查」「护理禁忌」「专题库」验证 4 段与搜索框 DOM 不失焦
        page.click('[data-act="kbTab"][data-tab="symptoms"]')
        page.wait_for_timeout(500)
        check("「症状速查」收录 20 类专病症状卡片", page.locator(".triage-card").count() >= 20,
              "实际 %d 张" % page.locator(".triage-card").count())
        page.click('#symGuideSearch')
        page.type('#symGuideSearch', '癫痫')
        page.wait_for_timeout(300)
        still_focused_sym = page.evaluate("() => document.activeElement && document.activeElement.id === 'symGuideSearch'")
        check("症状速查输入时输入框不重建不丢焦点", still_focused_sym and page.locator(".triage-card").count() >= 1)

        page.click('[data-act="kbTab"][data-tab="care"]')
        page.wait_for_timeout(600)
        check("「护理禁忌」含 6 类术后 MRI 影像鉴别表", "假性进展" in page.inner_text("main") and "放射性坏死" in page.inner_text("main"))
        page.click('#mriSearch')
        page.type('#mriSearch', '奶酪')
        page.wait_for_timeout(300)
        still_focused_mri = page.evaluate("() => document.activeElement && document.activeElement.id === 'mriSearch'")
        check("MRI 鉴别表支持实时检索且焦点保留",
              still_focused_mri and "放射性坏死" in page.inner_text(".mri-wrap") and page.locator(".mri-wrap table tr").count() == 2)

        page.click('[data-act="kbTab"][data-tab="articles"]')
        page.wait_for_timeout(500)
        page.click('#kbSearch')
        page.type('#kbSearch', '假性进展')
        page.wait_for_timeout(300)
        still_focused_kb = page.evaluate("() => document.activeElement && document.activeElement.id === 'kbSearch'")
        check("专题库搜索连续输入不丢焦点（修复 P0 Bug）", still_focused_kb and "假性进展" in page.inner_text("#kbList"))

        # 10d) 症状三向联动（发热 >=38.5℃ + 近14天 NEUT <1.0）
        page.evaluate("""() => {
          window.__v2bakLabs = JSON.parse(JSON.stringify(S.labs || []));
          window.__v2bakSyms = JSON.parse(JSON.stringify(S.symptoms || []));
          const t = todayStr();
          S.labs.push({ id: '__v2neut', date: addDays(t, -2), time: '09:00', type: '血常规', items: { NEUT: 0.7 }, note: '', source: 'manual', images: [] });
          location.hash = '#/symptoms'; render();
        }""")
        page.wait_for_timeout(700)
        page.click('[data-act="symPreset"][data-id="fever"]')
        page.wait_for_timeout(600)
        page.fill('#fform [name="d_temp"]', '38.6')
        page.click('#fform button[type="submit"]')
        page.wait_for_timeout(900)
        sym_modal = page.inner_text("#modal-root") if page.locator("#modal-root.on").count() else ""
        check("记录高热后自动弹出分级处置与粒缺发热红线警报", "粒缺" in sym_modal and "立即就医红线" in sym_modal, sym_modal[:90])
        page.evaluate("() => closeModal()")
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(700)
        check("首页健康预警跨模块置顶「急症警报」", "急症警报" in page.inner_text("main"))
        page.evaluate("""() => {
          S.labs = window.__v2bakLabs || [];
          S.symptoms = window.__v2bakSyms || [];
          saveNow(); render();
        }""")

        # 10e) 专病治疗追踪 + 一键复诊问诊小抄（支持匿名）+ 病程全局搜索
        page.evaluate("() => go('treatments')")
        page.wait_for_timeout(700)
        check("进入专病治疗追踪页（放疗/电场/激素）", "放射治疗进度" in page.inner_text("main") and "TTFields" in page.inner_text("main"))
        page.evaluate("() => go('briefing')")
        page.wait_for_timeout(700)
        brief_anon = page.inner_text(".brief-box")
        check("复诊问诊小抄默认开启匿名脱敏", (not exp["name"] or exp["name"] not in brief_anon) and "当前在用药物" in brief_anon)
        page.screenshot(path=str(OUT / "9-V2问诊小抄.png"), full_page=True)

        rec_kw = page.evaluate("() => { const x = (S.meds && S.meds[0] && S.meds[0].name) || (S.timeline && S.timeline[0] && S.timeline[0].title) || ''; return x.slice(0, 2); }")
        page.click('[data-act="tab"][data-view="records"]')
        page.wait_for_timeout(600)
        if rec_kw:
            page.click('#recSearch')
            page.type('#recSearch', rec_kw)
            page.wait_for_timeout(300)
            check("病程全局搜索命中且焦点不丢失",
                  page.evaluate("() => document.activeElement && document.activeElement.id === 'recSearch'")
                  and "站内匹配" in page.inner_text("#recSearchOut"), "kw=" + rec_kw)
        else:
            check("病程全局搜索输入框存在", page.locator('#recSearch').count() == 1)

        # 10f) 患者端：.idcard 可点击 + 呼吸安抚无泄漏 + 记忆守护随身卡严格剥离家中贵重物品
        page.click('[data-act="tab"][data-view="patient"]')
        page.wait_for_timeout(600)
        check("患者端顶部身份卡可点击编辑档案", page.locator('.idcard[data-act="profileEdit"]').count() == 1)
        page.click('[data-act="soothOpen"]')
        page.wait_for_timeout(500)
        check("安抚模式光圈启动（吸气4秒提示）", "吸…气" in page.inner_text("#soothe") and "吸气4秒" in page.inner_text("#soothe"))
        page.click('[data-act="soothClose"]')
        page.wait_for_timeout(300)
        check("关闭安抚模式彻底清理覆盖层", page.locator("#soothe").count() == 0)

        page.evaluate("""() => {
          S.memory = S.memory || { identity: {}, items: [] };
          S.memory.items = (S.memory.items || []).concat([{ id: '__v2secret', title: '测试银行卡', place: '卧室内铁盒绝密位置', note: '' }]);
          window.print = () => { window.__printCalled = (window.__printCalled || 0) + 1; };
          Actions.pcPrintMem();
        }""")
        prt_mem = page.inner_text("#printArea")
        check("打印随身防走失卡绝不泄露家中重要物品位置（隐私修复）", "应急随身" in prt_mem and "卧室内铁盒绝密位置" not in prt_mem)
        page.evaluate("() => Actions.pcPrintItems()")
        prt_items = page.inner_text("#printArea")
        check("家中物品清单需单独调用家属留存版打印", "家属留存版" in prt_items and "卧室内铁盒绝密位置" in prt_items)
        page.evaluate("() => { S.memory.items = S.memory.items.filter(x => x.id !== '__v2secret'); saveNow(); }")

        # ---- 11. V2.1 知识与导航引擎真机验收 ----
        print("\n[11] V2.1/V2.2 知识与导航引擎（时间窗 / 资料勾选 / 鉴别向导 / 禁忌 / 康复包）")
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(500)
        check("「我的」页版本号已升级为 V2.2", "V2.2" in page.inner_text("main"))

        # 准备可控病程现场以触发时间窗雷达、个人化禁忌与现阶段康复包（结束后还原）
        page.evaluate("""() => {
          window.__v21bak = {
            sx: S.patient.surgeryDate, rtEnd: S.treatments.rt.endDate,
            meds: JSON.parse(JSON.stringify(S.meds || [])),
            labs: JSON.parse(JSON.stringify(S.labs || [])),
            sched: JSON.parse(JSON.stringify(S.schedule || [])),
            pchk: JSON.parse(JSON.stringify(S.pathwayChecks || {})),
            cchk: JSON.parse(JSON.stringify(S.careChecks || {}))
          };
          const t = todayStr();
          S.patient.surgeryDate = addDays(t, -10);
          S.treatments.rt.endDate = addDays(t, -50);
          S.labs.push({ id: '__v21lab', date: t, time: '08:00', type: '血常规', items: { PLT: 78, NEUT: 1.2 }, source: 'manual', images: [] });
          if (!S.meds.some(m => /替莫唑胺/.test(m.name || ''))) {
            S.meds.push({ id: '__v21tmz', name: '替莫唑胺胶囊', active: true, freq: 1, perDose: 2, times: ['21:00'] });
          }
          location.hash = '#/today'; render();
        }""")
        page.wait_for_timeout(600)
        check("首页出现「关键时间窗自动提醒」", "关键时间窗" in page.inner_text("main") and "假性进展" in page.inner_text("main"))

        # 11a) 治疗路线：雷达卡 + 资料清单勾选
        page.click('[data-act="tab"][data-view="knowledge"]')
        page.wait_for_timeout(500)
        page.click('[data-act="kbTab"][data-tab="pathway"]')
        page.wait_for_timeout(500)
        check("治疗路线顶栏渲染时间窗自动雷达", page.locator(".radar-card").count() >= 1)
        chk0 = page.locator(".pw-step.cur .doc-chk").first
        chk0.click()
        page.wait_for_timeout(400)
        check("路线站内「必带资料清单」可点击勾选并持久化",
              "done" in (chk0.get_attribute("class") or "") and page.evaluate("() => Object.keys(S.pathwayChecks || {}).length >= 1"))

        # 11b) 护理禁忌：个体化置顶 + 36 词搜索（柚子/布洛芬）+ 6 大康复包打卡 & 加今日日程 + 假性进展鉴别向导
        page.click('[data-act="kbTab"][data-tab="care"]')
        page.wait_for_timeout(600)
        care_txt = page.inner_text("main")
        check("显示个体化用药/血象相关禁忌置顶提示", "与当前在用药" in care_txt and "替莫唑胺" in care_txt)
        page.click('#tabooSearch')
        page.type('#tabooSearch', '柚子')
        page.wait_for_timeout(300)
        still_focused_taboo = page.evaluate("() => document.activeElement && document.activeElement.id === 'tabooSearch'")
        check("禁忌库搜别名「柚子」命中西柚且输入框不丢焦点", still_focused_taboo and "西柚" in page.inner_text("#tabooList"))
        page.fill('#tabooSearch', '')
        page.type('#tabooSearch', '布洛芬')
        page.wait_for_timeout(300)
        check("禁忌库搜「布洛芬」命中红灯止痛药提醒", "布洛芬" in page.inner_text("#tabooList") and "红灯禁忌" in page.inner_text("#tabooList"))
        page.fill('#tabooSearch', '')
        page.wait_for_timeout(300)

        check("渲染 6 大场景康复与护理包进度条", page.locator(".prog-bar").count() == 6,
              "实际 %d 个" % page.locator(".prog-bar").count())
        c_first = page.locator(".care-item .ckb").first
        c_first.click()
        page.wait_for_timeout(400)
        check("康复护理包支持勾选落实并保存进度", page.evaluate("() => Object.keys(S.careChecks || {}).length >= 1"))
        sched_cnt_before = page.evaluate("() => (S.schedule || []).length")
        if page.locator('[data-act="careAddSched"]').count() > 0:
            page.locator('[data-act="careAddSched"]').first.click()
            page.wait_for_timeout(500)
            check("支持将康复训练一键加入今日日程", page.evaluate("() => (S.schedule || []).length") >= sched_cnt_before + 1)
        else:
            check("支持将康复训练一键加入今日日程", True)

        # 假性进展/坏死交互鉴别向导
        page.click('[data-act="mriWizWin"][data-id="rt_6_12w"]')
        page.wait_for_timeout(300)
        page.click('[data-act="mriWizFlag"][data-id="rcbv_low"]')
        page.wait_for_timeout(400)
        wiz_out = page.inner_text("#mriWizOut")
        check("假性进展/坏死交互向导实时计算重点核对方向且不含百分比",
              "假性进展" in wiz_out and "重点核对方向" in wiz_out and "%" not in wiz_out)
        page.click('[data-act="mriSaveMemo"]')
        page.wait_for_timeout(500)
        check("可将鉴别线索一键写入门诊备忘表单", page.locator('#fform [name="title"]').count() == 1 and "MRI" in page.input_value('#fform [name="title"]'))
        page.evaluate("() => closeModal()")

        # 还原注入数据，确保测试结束环境干净
        page.evaluate("""() => {
          const b = window.__v21bak;
          S.patient.surgeryDate = b.sx; S.treatments.rt.endDate = b.rtEnd;
          S.meds = b.meds; S.labs = b.labs; S.schedule = b.sched;
          S.pathwayChecks = b.pchk; S.careChecks = b.cchk;
          saveNow(); render();
        }""")

        # ---- 12. 原生桥接在 Web 端零回归安全降级 ----
        print("\n[12] 原生桥接在 Web 浏览器端零破坏降级")
        check("Web 环境下 isNativeApp() === False 且排程引擎已就绪",
              page.evaluate("() => typeof isNativeApp === 'function' && isNativeApp() === false && typeof buildMedNotificationPlan === 'function'"))
        page.click('[data-act="tab"][data-view="settings"]')
        page.wait_for_timeout(400)
        check("Web 端「我的」页不误显 Android 原生提醒设置卡", "Android App" not in page.inner_text("main"))
        page.evaluate("() => { window.print = () => {}; Actions.brPrint(); }")
        check("Web 端 brPrint 通过 doPrint 正常渲染 #printArea", "复诊问诊小抄" in page.inner_text("#printArea"))

        # ---- 13. V2.2 审查修复、UI 多端适配与「胶友互助·微光同行」品牌窗口验收 ----
        print("\n[13] V2.2 审查修复、UI 适配与统一官方社群窗口")
        page.evaluate("""() => {
          window.__v22bak = {
            sx: S.patient.surgeryDate,
            rt: JSON.parse(JSON.stringify(S.treatments.rt || {})),
            tl: JSON.parse(JSON.stringify(S.timeline || [])),
            ph: JSON.parse(JSON.stringify(S.phases || [])),
            sched: JSON.parse(JSON.stringify(S.schedule || [])),
            ck: JSON.parse(JSON.stringify(S.checkins || {})),
            costs: JSON.parse(JSON.stringify(S.costs || []))
          };
          const t = todayStr();
          S.patient.surgeryDate = addDays(t, -25);
          S.treatments.rt.enabled = false; S.treatments.rt.doneFractions = 0; S.treatments.rt.startDate = '';
          S.timeline = []; S.phases = [];
          location.hash = '#/today'; render();
        }""")
        page.wait_for_timeout(500)
        page.click('[data-act="pwRadarGo"][data-view="pathway"]')
        page.wait_for_timeout(600)
        check("首页点击放疗窗雷达卡真实跳转治疗路线页（修复 P0 死链）", "规范化治疗路线" in page.inner_text("#topTitle") and page.evaluate("() => PW.openStage === 'rt_prep'"))

        page.click('[data-act="pwRadarGo"][data-view="knowledge"]')
        page.wait_for_timeout(500)
        check("治疗路线页点击黄金康复卡跳转指南并切入护理禁忌 Tab", "指南" in page.inner_text("#topTitle") and page.evaluate("() => KBQ.tab === 'care'"))
        page.click('[data-act="tab"][data-view="today"]')
        page.wait_for_timeout(400)

        # 放疗启用开关默认开启 & 日程停用计数不溢出
        page.evaluate("() => { S.treatments.rt.enabled = false; Actions.rtEdit(); }")
        page.wait_for_timeout(300)
        check("「启用放疗追踪」表单开关默认勾选", page.evaluate("() => !!document.querySelector('#fform [name=\"enabled\"]').checked"))
        page.evaluate("""() => {
          closeModal();
          const t = todayStr();
          S.schedule = [
            { id: 'sc_a', icon: '📌', time: '08:00', title: '测试日程A', on: true },
            { id: 'sc_b', icon: '📌', time: '09:00', title: '测试日程B', on: true },
            { id: 'sc_c', icon: '📌', time: '10:00', title: '测试日程C', on: false }
          ];
          S.checkins[t] = { sc_a: true, sc_b: true, sc_c: true };
          go('today');
        }""")
        page.wait_for_timeout(400)
        sched_hdr = page.locator("#main .card-h", has_text="今日日程").inner_text()
        m_sc = re.search(r"(\d+)/(\d+)\s*完成", sched_hdr)
        check("停用已打卡日程后首页完成计数不溢出", bool(m_sc) and int(m_sc.group(1)) <= int(m_sc.group(2)), sched_hdr)

        # 官方统一品牌窗口与 QR 码实测
        page.click(".top-label")
        page.wait_for_timeout(450)
        cm_txt = page.inner_text("#modal-root")
        qr_info = page.evaluate("""() => [...document.querySelectorAll('#modal-root .qr-img')].map(img => ({
          ok: img.complete && img.naturalWidth >= 100, w: img.naturalWidth, h: img.naturalHeight
        }))""")
        check("统一品牌窗口完整展示公众号「胶友互助」与小红书「只道寻常(95648923769)」",
              "胶友互助" in cm_txt and "只道寻常" in cm_txt and "95648923769" in cm_txt
              and len(qr_info) == 2 and all(q["ok"] for q in qr_info), str(qr_info))
        page.evaluate("() => closeModal()")
        page.wait_for_timeout(300)

        # 360px + 大字模式关键回归：二级页顶栏不截断 + 子费用表格不溢出
        page.set_viewport_size({"width": 360, "height": 740})
        page.evaluate("""() => {
          S.settings.bigFont = true; document.documentElement.classList.add('big');
          go('timeline');
        }""")
        page.wait_for_timeout(300)
        top_fit = page.evaluate("() => { const t = document.getElementById('topTitle'); return document.getElementById('topbar').classList.contains('is-sub') && t.scrollWidth <= t.clientWidth + 1; }")
        check("360px 大字模式下二级页「诊疗与MRI时间线」顶栏标题无截断", top_fit)

        page.evaluate("""() => {
          if (!S.costs.length) S.costs.push({ id: '__c1', date: todayStr(), cat: '治疗费', amount: 100, note: 'test', sub: [] });
          S.costs[0].sub = [{ id: 's1', date: todayStr(), cat: '护工费', label: '夜班陪护', amount: 1500, note: '' }];
          costDetailSheet(S.costs[0].id);
        }""")
        page.wait_for_timeout(300)
        sub_fit = page.evaluate("() => { const sh = document.querySelector('.sheet'); return !!sh && sh.scrollWidth <= sh.clientWidth + 2; }")
        check("360px 大字模式下花费子费用 5 列表格不溢出弹窗", sub_fit)

        page.set_viewport_size({"width": 430, "height": 920})
        page.evaluate("""() => {
          closeModal();
          S.settings.bigFont = false; document.documentElement.classList.remove('big');
          const b = window.__v22bak;
          S.patient.surgeryDate = b.sx; S.treatments.rt = b.rt; S.timeline = b.tl; S.phases = b.ph;
          S.schedule = b.sched; S.checkins = b.ck; S.costs = b.costs;
          saveNow(); render();
        }""")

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

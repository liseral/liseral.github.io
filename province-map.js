// Progressive enhancement. All numbers and names live in the accessible HTML table.
(() => {
    "use strict";
    const byId = id => document.getElementById("atlas-" + id);
    if (!byId("interactive") || typeof provinceShapes === "undefined" ||
        typeof offshoreLines === "undefined" || !window.SVGSVGElement) return;

    const map = byId("map"), regions = byId("regions"), overlay = byId("annotations");
    const a = byId("a"), b = byId("b");
    const metrics = {
        life: {
            label: ["出生时预期寿命", "Life expectancy at birth"],
            units: ["岁", "years"],
            thresholds: [75, 77, 78, 79, 81],
            colors: ["#e0f1e9", "#b8e1cf", "#89c9b5", "#4ca68f", "#237969", "#104a44"]
        },
        gdp: {
            label: ["人均 GDP", "GDP per capita"],
            units: ["元", "CNY"],
            thresholds: [50000, 60000, 70000, 90000, 150000],
            colors: ["#e2eef6", "#bed8e8", "#8dbbd5", "#5195b2", "#286984", "#153e56"]
        }
    };
    function readNumber(cell) {
        const s = cell.textContent.trim().replaceAll(",", "");
        return s !== "" && Number.isFinite(Number(s)) ? Number(s) : null;
    }
    const rows = Array.from(byId("table").querySelectorAll("tbody tr"), tr => ({
        code: tr.dataset.code,
        names: Array.from(tr.cells[0].querySelectorAll("span"), node => node.textContent),
        life: readNumber(tr.cells[1]),
        gdp: readNumber(tr.cells[2])
    }));
    const data = new Map(rows.map(row => [row.code, row]));
    if (data.size !== rows.length || data.size !== Object.keys(provinceShapes).length ||
        rows.some(r => !provinceShapes[r.code]?.d || r.names.length !== 2)) return;

    const radios = Array.from(document.querySelectorAll('input[name="atlas-metric"]'));
    let key = radios.find(r => r.checked).value;
    let lang = 0;
    let preview = null;
    const label = pair => pair[lang];
    const name = code => label(data.get(code).names);
    const number = (value, metric) => value === null ? "—" :
        metric === "life" ? value.toFixed(2) : value.toLocaleString("en-US");
    const withUnit = (row, metric) => row[metric] === null ? label(["暂无数据", "No data"]) :
        number(row[metric], metric) + " " + label(metrics[metric].units);
    const describe = r => label(r.names) + " · " + withUnit(r, "life") + " · " + withUnit(r, "gdp");

    function node(tag, text, cls) {
        const item = document.createElement(tag);
        if (text !== undefined) item.textContent = text;
        if (cls) item.className = cls;
        return item;
    }
    function svg(tag, attrs) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        return el;
    }
    const readout = node("div", undefined, "atlas-readout");
    readout.setAttribute("aria-hidden", "true");
    map.after(readout);
    byId("offshore").setAttribute("d", offshoreLines);

    function drawKey() {
        const m = metrics[key];
        const scale = byId("scale");
        scale.replaceChildren();
        m.colors.forEach((color, i) => {
            const part = node("span");
            part.style.setProperty("--step", color);
            const t = m.thresholds[i];
            if (t) part.append(node("b", key === "life" ? t : label([t / 10000 + "万", t / 1000 + "k"])));
            scale.append(part);
        });
        const info = label(m.label) + " (" + label(m.units) + ")";
        const missing = rows.filter(r => r[key] === null).length;
        byId("legend").textContent = info + label([" · 颜色越深，数值越高", " · Darker means higher"]) +
            (missing ? label([" · 灰色为缺失", " · Gray means missing"]) : "");
        byId("map-title").textContent = label(["中国省级数据", "China by region"]) + " · 2020 · " + info;
        for (const r of rows) {
            const bin = m.thresholds.filter(t => r[key] >= t).length;
            r.path.setAttribute("fill", r[key] === null ? "#a9adaf" : m.colors[bin]);
            r.path.setAttribute("aria-label", describe(r));
        }
    }

    // Keep symbols off the smaller polygons. The line points to a verified interior point.
    const callouts = {
        "110000": [1110, 386], "120000": [1110, 466], "310000": [1190, 628],
        "460000": [701, 984], "710000": [1200, 836], "810000": [1035, 941],
        "820000": [932, 1002]
    };
    function marker(code, text, color) {
        const {x, y} = provinceShapes[code];
        const [cx, cy] = callouts[code] || [x, y];
        if (callouts[code]) {
            const line = {x1:x, y1:y, x2:cx, y2:cy};
            overlay.append(svg("line", {...line, stroke:"#fff", "stroke-width": 7}),
                svg("line", {...line, stroke:color, "stroke-width": 3}),
                svg("circle", {cx:x, cy:y, r:6, fill:color, stroke:"#fff", "stroke-width": 2}));
        }
        const g = svg("g", {transform: "translate(" + cx + " " + cy + ")"});
        const attrs = {fill: color, stroke: "#fff", "stroke-width": 4};
        g.append(text === "A" ? svg("circle", {...attrs, r: 29}) :
            svg("rect", {...attrs, x: -27, y: -27, width: 54, height: 54, rx: 4}));
        const t = svg("text", {"text-anchor": "middle", y: 12});
        t.textContent = text;
        g.append(t);
        overlay.append(g);
    }
    function inspect(code) {
        preview = code;
        const r = data.get(code || a.value);
        readout.replaceChildren(node("strong", label(r.names)), node("span", withUnit(r, key)));
        overlay.replaceChildren();
        const shape = provinceShapes[r.code];
        overlay.append(svg("path", {d: shape.d, stroke: "#17383d", "stroke-width": 2.6,
            "stroke-linejoin": "round", fill: "none"}));
        if (a.value !== b.value) marker(b.value, "B", "#835812");
        marker(a.value, "A", "#17383d");
    }

    function compare() {
        const first = data.get(a.value), second = data.get(b.value);
        const blocks = [key, key === "life" ? "gdp" : "life"].map(metric => {
            const m = metrics[metric];
            const block = node("div", undefined, "atlas-line" + (key === metric ? " active" : ""));
            block.append(node("h3", label(m.label) + " (" + label(m.units) + ")"));
            const values = node("div", undefined, "atlas-values");
            for (const row of [first, second]) {
                const value = node("span", number(row[metric], metric));
                value.prepend(node("span", label(row.names) + " ", "atlas-value-name"));
                values.append(value);
            }
            let diff = "—";
            if (first[metric] !== null && second[metric] !== null) {
                const d = first[metric] - second[metric];
                diff = (d > 0 ? "+" : d < 0 ? "−" : "") + number(Math.abs(d), metric) + " " + label(m.units);
            }
            block.append(values, node("div", "A − B   " + diff, "atlas-difference"));
            return block;
        });
        byId("results").replaceChildren(...blocks);
        const focused = regions.contains(document.activeElement);
        for (const row of rows) {
            row.path.setAttribute("aria-pressed", String(a.value === row.code));
            if (!focused) row.path.setAttribute("tabindex", a.value === row.code ? "0" : "-1");
        }
        inspect(null);
    }
    function commit(code) {
        a.value = code;
        compare();
    }

    // One tab stop for the whole map; both native menus remain usable at any size.
    function navigate(event, index) {
        const k = event.key;
        if (k === "Enter" || k === " ") {
            event.preventDefault();
            commit(rows[index].code);
            return;
        }
        if (k === "Escape") { inspect(null); return; }
        const moves = {ArrowLeft: index - 1, ArrowUp: index - 1, ArrowRight: index + 1,
            ArrowDown: index + 1, Home: 0, End: rows.length - 1};
        if (!Object.hasOwn(moves, k)) return;
        event.preventDefault();
        const target = rows[(moves[k] + rows.length) % rows.length].path;
        target.focus({preventScroll: true});
    }
    rows.forEach((row, i) => {
        const path = svg("path", {d: provinceShapes[row.code].d, role: "button",
            "data-code": row.code, tabindex: "-1"});
        path.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") inspect(row.code); });
        path.addEventListener("pointerleave", () => {
            if (preview === row.code) inspect(regions.contains(document.activeElement) ?
                document.activeElement.dataset.code : null);
        });
        path.addEventListener("focus", () => {
            for (const item of rows) item.path.setAttribute("tabindex", item === row ? "0" : "-1");
            inspect(row.code);
        });
        path.addEventListener("blur", () => inspect(null));
        path.addEventListener("click", () => commit(row.code));
        path.addEventListener("keydown", event => navigate(event, i));
        regions.append(path);
        row.path = path;
    });
    for (const select of [a, b]) select.addEventListener("change", compare);
    radios.forEach(input => input.addEventListener("change", () => {
        if (!input.checked) return;
        key = input.value;
        drawKey();
        compare();
    }));
    function localize() {
        lang = document.documentElement.lang.startsWith("en") ? 1 : 0;
        const saved = [a.value || "460000", b.value || "650000"];
        [a, b].forEach((select, i) => {
            select.replaceChildren(...rows.map(r => new Option(name(r.code), r.code)));
            select.value = saved[i];
            select.setAttribute("aria-label", i ? label(["比较地区 B", "Comparison region B"]) :
                label(["查看地区 A", "Selected region A"]));
        });
        byId("inset").textContent = label(["南海诸岛", "S. China Sea"]);
        drawKey();
        compare();
    }
    localize();
    new MutationObserver(localize).observe(document.documentElement, {attributes: true, attributeFilter: ["lang"]});
    byId("interactive").hidden = false;
    if (!location.hash.startsWith("#atlas-table")) byId("table").open = false;
})();

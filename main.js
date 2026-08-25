/* --- ビューポート設定 --- */
const viewport = { width: 0, height: 0, aspect: 2.2 };
const margin = { top: 60, right: 60, bottom: 60, left: 60 };

/* --- DOMコンテナ --- */
let viewportContainer;
let chartContainer;
let axisContainer;
let xAxisGroup;
let axisUnit;
let tooltipContainer;

/* --- データ & ステート --- */
let dataAll = [];

const targetCities = [
    "宮代町",
    "白岡市",
    "杉戸町",
    "久喜市",
    "春日部市",
    "幸手市"
];

const dimensions = [
    { label: "総人口", value: "total", unit: "人" },
    { label: "15歳未満人口", value: "young", unit: "人" },
    { label: "15〜64歳人口", value: "work", unit: "人" },
    { label: "65歳以上人口", value: "elder", unit: "人" }
];

/*
 * chartMode
 * population = 今までの蜂群図
 * age       = 年齢構成100%積み上げ棒グラフ
 */
const state = {
    chartMode: "population",
    selectedDimension: dimensions[0].value,
    selectedUnit: dimensions[0].unit,
    selectedLabel: dimensions[0].label
};

/* --- スケール --- */
const xScale = d3.scaleLinear();
const areaScale = d3.scaleSqrt();

const beeRadiusRange = [16, 32];

/* 年齢構成用 */
const ageColors = {
    young: "#38bdf8",
    work: "#94a3b8",
    elder: "#64748b"
};

const ageLabels = {
    young: "15歳未満",
    work: "15〜64歳",
    elder: "65歳以上"
};

/* --- ユーティリティ関数 --- */

function parseNumber(val) {
    if (val === undefined || val === null) return 0;

    const cleanStr = String(val)
        .replace(/,/g, "")
        .trim();

    const num = Number.parseFloat(cleanStr);

    return Number.isNaN(num) ? 0 : num;
}

function formatValue(value) {
    const num = Number(value);

    return Number.isFinite(num)
        ? num.toLocaleString("ja-JP")
        : (value ?? "-");
}

function formatPercent(value) {
    return `${Number(value).toFixed(1)}%`;
}

function getBeeY() {
    return (viewport.height / 2) - (margin.bottom / 4);
}

/* --- 01. ビューポートサイズの取得 --- */

function getWindowSize() {
    const container = document.querySelector("#viewportContainer");

    const containerWidth = container
        ? container.getBoundingClientRect().width
        : 800;

    viewport.width = Math.max(Math.round(containerWidth), 320);
    viewport.height = Math.round(viewport.width / viewport.aspect);
}

/* --- 02. SVG・コンテナ初期化 --- */

function initViewport() {
    const container = d3.select("#viewportContainer");

    container.selectAll("*").remove();

    viewportContainer = container
        .append("svg")
        .attr("id", "svgArea")
        .attr("width", viewport.width)
        .attr("height", viewport.height)
        .attr("viewBox", `0 0 ${viewport.width} ${viewport.height}`)
        .attr("preserveAspectRatio", "xMidYMid");

    chartContainer = viewportContainer
        .append("g")
        .attr("id", "chartContainer");

    axisContainer = viewportContainer
        .append("g")
        .attr("id", "axisContainer")
        .attr(
            "transform",
            `translate(0,${viewport.height - margin.bottom})`
        );

    xAxisGroup = axisContainer
        .append("g")
        .attr("id", "xAxis")
        .attr("class", "axis");

    axisUnit = axisContainer
        .append("g")
        .attr("id", "axisUnit")
        .attr("class", "axis-unit")
        .attr(
            "transform",
            `translate(${viewport.width - margin.right},-12)`
        )
        .attr("text-anchor", "start");

    tooltipContainer = d3.select("#tooltipContainer");

    if (tooltipContainer.empty()) {
        tooltipContainer = container
            .append("div")
            .attr("id", "tooltipContainer")
            .style("opacity", 0);
    }
}

/* --- 03. CSVデータロードと加工 --- */

async function loadData() {

    const textData = await d3.text("SSDSE-A-2026.csv");

    const lines = textData.split(/\r\n|\n/);

    /*
     * 市区町村が含まれるヘッダー行を探す
     */
    let headerIndex = lines.findIndex(line =>
        line.includes("市区町村")
    );

    if (headerIndex === -1) {
        headerIndex = 2;
    }

    const cleanCsvText = lines
        .slice(headerIndex)
        .join("\n");

    const rawData = d3.csvParse(cleanCsvText);

    if (rawData.length === 0) {
        throw new Error("CSVデータが読み込めませんでした。");
    }

    const firstRow = rawData[0];
    const keysInRow = Object.keys(firstRow);

    /*
     * 各カラムキーを特定
     */
    const cityKey =
        keysInRow.find(k => k === "市区町村") ||
        keysInRow[2];

    const totalKey =
        keysInRow.find(
            k =>
                (
                    k.includes("総人口") &&
                    !k.includes("男") &&
                    !k.includes("女")
                ) ||
                k === "A1101"
        ) ||
        keysInRow[3];

    const youngKey =
        keysInRow.find(
            k =>
                (
                    k.includes("15歳未満人口") &&
                    !k.includes("男") &&
                    !k.includes("女")
                ) ||
                k === "A1301"
        );

    const workKey =
        keysInRow.find(
            k =>
                (
                    k.includes("15～64歳人口") &&
                    !k.includes("男") &&
                    !k.includes("女")
                ) ||
                k === "A1302"
        );

    const elderKey =
        keysInRow.find(
            k =>
                (
                    k.includes("65歳以上人口") &&
                    !k.includes("男") &&
                    !k.includes("女")
                ) ||
                k === "A1303"
        );

    dataAll = [];

    rawData.forEach((d, idx) => {

        const cityName = d[cityKey]
            ? String(d[cityKey]).trim()
            : "";

        const matchedCity = targetCities.find(
            c => cityName.includes(c)
        );

        if (matchedCity) {

            dataAll.push({
                id: `city-${idx}`,

                city: matchedCity,

                total: parseNumber(d[totalKey]),
                young: parseNumber(d[youngKey]),
                work: parseNumber(d[workKey]),
                elder: parseNumber(d[elderKey]),

                isTarget: matchedCity === "宮代町"
            });
        }
    });

    /*
     * 自治体の重複除去
     */
    const uniqueMap = new Map();

    dataAll.forEach(item => {
        uniqueMap.set(item.city, item);
    });

    dataAll = Array.from(uniqueMap.values());

    if (dataAll.length === 0) {
        throw new Error(
            "対象自治体のデータが見つかりませんでした。"
        );
    }
}

/* --- 04. コントロール（UI）初期化 --- */

function initControls() {

    const selectorContainer =
        d3.select("#variableSelector");

    selectorContainer.selectAll("*").remove();

    /*
     * グラフモード切り替え
     */
    const modeForm = selectorContainer
        .append("div")
        .attr(
            "class",
            "flex flex-wrap items-center justify-center gap-3 mb-3"
        );

    const modes = [
        {
            label: "人口規模",
            value: "population"
        },
        {
            label: "年齢構成",
            value: "age"
        }
    ];

    const modeLabels = modeForm
        .selectAll("label")
        .data(modes)
        .join("label")
        .attr(
            "class",
            "control-label cursor-pointer inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-lg transition-colors"
        );

    modeLabels
        .append("input")
        .attr("type", "radio")
        .attr("class", "control-radio chart-mode accent-sky-600")
        .attr("name", "chartMode")
        .attr("value", d => d.value)
        .property(
            "checked",
            d => d.value === state.chartMode
        );

    modeLabels
        .append("span")
        .attr(
            "class",
            "control-chip text-sm font-semibold text-slate-700"
        )
        .text(d => d.label);

    /*
     * 人口規模モードの詳細選択
     */
    const dimensionForm = selectorContainer
        .append("div")
        .attr(
            "id",
            "dimensionControls"
        )
        .attr(
            "class",
            "flex flex-wrap items-center justify-center gap-3"
        );

    renderDimensionControls();

    /*
     * グラフモード変更
     */
    d3.selectAll(".chart-mode")
        .on("change", async function(event) {

            state.chartMode =
                event.currentTarget.value;

            updateDimensionVisibility();

            await renderCurrentChart();
        });
}

/* --- 人口指標のコントロール --- */

function renderDimensionControls() {

    const dimensionForm =
        d3.select("#dimensionControls");

    dimensionForm.selectAll("*").remove();

    const labels = dimensionForm
        .selectAll("label")
        .data(dimensions, d => d.value)
        .join("label")
        .attr(
            "class",
            "control-label cursor-pointer inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 px-3.5 py-1.5 rounded-lg transition-colors"
        );

    labels
        .append("input")
        .attr("type", "radio")
        .attr(
            "class",
            "control-radio measure accent-sky-600"
        )
        .attr("name", "measure")
        .attr("value", d => d.value)
        .property(
            "checked",
            d =>
                d.value ===
                state.selectedDimension
        );

    labels
        .append("span")
        .attr(
            "class",
            "control-chip text-sm font-semibold text-slate-700"
        )
        .text(d => d.label);

    d3.selectAll(".measure")
        .on("change", async function(event) {

            state.selectedDimension =
                event.currentTarget.value;

            const selected =
                dimensions.find(
                    d =>
                        d.value ===
                        state.selectedDimension
                );

            state.selectedUnit =
                selected.unit;

            state.selectedLabel =
                selected.label;

            await renderCurrentChart();
        });
}

/* --- コントロール表示切り替え --- */

function updateDimensionVisibility() {

    d3.select("#dimensionControls")
        .style(
            "display",
            state.chartMode === "population"
                ? "flex"
                : "none"
        );
}

/* --- 現在のグラフを描画 --- */

async function renderCurrentChart() {

    if (state.chartMode === "population") {

        setPopulationScales();
        parsePopulationData();
        renderPopulationAxes();
        renderBees();
        bindInteractions();

    } else {

        renderAgeComposition();
        bindAgeInteractions();
    }
}

/* =========================================================
   人口規模：蜂群図
   ========================================================= */

/* --- スケール設定 --- */

function setPopulationScales() {

    const extent = d3.extent(
        dataAll,
        d =>
            Number(
                d[state.selectedDimension]
            )
    );

    xScale
        .domain([
            extent[0] ?? 0,
            extent[1] ?? 100
        ])
        .nice()
        .range([
            margin.left + 30,
            viewport.width -
            margin.right -
            30
        ]);

    areaScale
        .domain([
            extent[0] ?? 0,
            extent[1] ?? 100
        ])
        .range(beeRadiusRange);
}

/* --- 物理シミュレーション --- */

function parsePopulationData() {

    const simulation =
        d3.forceSimulation(dataAll)
            .force(
                "x",
                d3.forceX(
                    d =>
                        xScale(
                            Number(
                                d[state.selectedDimension]
                            )
                        )
                ).strength(1.2)
            )
            .force(
                "y",
                d3.forceY(
                    getBeeY()
                ).strength(0.2)
            )
            .force(
                "collide",
                d3.forceCollide(
                    d =>
                        areaScale(
                            Number(
                                d[state.selectedDimension]
                            )
                        ) + 4
                ).iterations(3)
            )
            .stop();

    for (let i = 0; i < 200; ++i) {
        simulation.tick();
    }
}

/* --- 軸描画 --- */

function renderPopulationAxes() {

    axisContainer.style("display", null);

    const xAxis =
        d3.axisBottom(xScale)
            .ticks(6)
            .tickSizeOuter(0);

    xAxisGroup
        .transition()
        .duration(800)
        .call(xAxis);

    axisUnit
        .selectAll("text")
        .data([
            `（${state.selectedUnit}）`
        ])
        .join("text")
        .attr(
            "class",
            "units text-xs fill-slate-500 font-medium"
        )
        .text(d => d);
}

/* --- 蜂群図描画 --- */

function renderBees() {

    /*
     * 年齢構成用の要素を消す
     */
    chartContainer
        .selectAll(".age-chart")
        .remove();

    const groups =
        chartContainer
            .selectAll(".bee-group")
            .data(
                dataAll,
                d => d.city
            )
            .join(
                enter => {

                    const g =
                        enter
                            .append("g")
                            .attr(
                                "class",
                                "bee-group cursor-pointer"
                            );

                    g.append("circle")
                        .attr("class", "bee");

                    g.append("text")
                        .attr(
                            "class",
                            "bee-label"
                        );

                    return g;
                },

                update => update,

                exit => exit.remove()
            );

    /*
     * 円
     */
    groups
        .select(".bee")
        .transition()
        .duration(1000)
        .ease(d3.easeCubicOut)
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
        .attr(
            "r",
            d =>
                areaScale(
                    Number(
                        d[state.selectedDimension]
                    )
                )
        )
        .style(
            "fill",
            d =>
                d.isTarget
                    ? "#0284c7"
                    : "#e2e8f0"
        )
        .style(
            "stroke",
            d =>
                d.isTarget
                    ? "#0369a1"
                    : "#94a3b8"
        )
        .style(
            "stroke-width",
            d =>
                d.isTarget ? 3 : 1.5
        )
        .style(
            "fill-opacity",
            d =>
                d.isTarget
                    ? 0.95
                    : 0.85
        );

    /*
     * 自治体名
     */
    groups
        .select(".bee-label")
        .transition()
        .duration(1000)
        .ease(d3.easeCubicOut)
        .attr("x", d => d.x)
        .attr(
            "y",
            d => d.y + 4
        )
        .attr(
            "text-anchor",
            "middle"
        )
        .attr(
            "font-size",
            d =>
                d.isTarget
                    ? "13px"
                    : "11px"
        )
        .attr(
            "font-weight",
            d =>
                d.isTarget
                    ? "bold"
                    : "600"
        )
        .attr(
            "fill",
            d =>
                d.isTarget
                    ? "#ffffff"
                    : "#334155"
        )
        .text(d => d.city);
}

/* --- 蜂群図インタラクション --- */

function bindInteractions() {

    chartContainer
        .selectAll(".bee-group")
        .on("mouseover", function() {

            d3.select(this).raise();

            d3.select(this)
                .select(".bee")
                .transition()
                .duration(150)
                .style(
                    "stroke",
                    "#0f172a"
                )
                .style(
                    "stroke-width",
                    3
                );
        })

        .on(
            "mousemove",
            function(event, d) {

                const containerRect =
                    document
                        .querySelector(
                            "#viewportContainer"
                        )
                        .getBoundingClientRect();

                tooltipContainer
                    .html(`
                        <div class="font-bold text-sm border-b border-slate-700 pb-1 mb-1 ${
                            d.isTarget
                                ? "text-sky-300"
                                : "text-slate-100"
                        }">
                            ${d.city}
                            ${
                                d.isTarget
                                    ? "★対象自治体"
                                    : ""
                            }
                        </div>

                        <div>
                            ${state.selectedLabel}:
                            <strong>
                                ${formatValue(
                                    d[
                                        state
                                            .selectedDimension
                                    ]
                                )}
                                ${state.selectedUnit}
                            </strong>
                        </div>

                        <div class="mt-1.5 pt-1.5 border-t border-slate-700 text-xs text-slate-300">
                            ・総人口:
                            ${formatValue(d.total)}人<br>

                            ・15歳未満:
                            ${formatValue(d.young)}人<br>

                            ・15〜64歳:
                            ${formatValue(d.work)}人<br>

                            ・65歳以上:
                            ${formatValue(d.elder)}人
                        </div>
                    `)
                    .style(
                        "top",
                        `${
                            event.clientY -
                            containerRect.top -
                            80
                        }px`
                    )
                    .style(
                        "left",
                        `${
                            event.clientX -
                            containerRect.left +
                            15
                        }px`
                    )
                    .style(
                        "opacity",
                        1
                    );
            }
        )

        .on(
            "mouseout",
            function(event, d) {

                d3.select(this)
                    .select(".bee")
                    .transition()
                    .duration(150)
                    .style(
                        "stroke",
                        d.isTarget
                            ? "#0369a1"
                            : "#94a3b8"
                    )
                    .style(
                        "stroke-width",
                        d.isTarget
                            ? 3
                            : 1.5
                    );

                tooltipContainer
                    .style(
                        "opacity",
                        0
                    );
            }
        );
}

/* =========================================================
   年齢構成：100%積み上げ棒グラフ
   ========================================================= */

function renderAgeComposition() {

    /*
     * 蜂群図を削除
     */
    chartContainer
        .selectAll(".bee-group")
        .remove();

    /*
     * 人口用の軸を非表示
     */
    axisContainer
        .style("display", "none");

    /*
     * 年齢構成の描画領域
     */
    const width =
        viewport.width -
        margin.left -
        margin.right;

    const height =
        viewport.height -
        margin.top -
        margin.bottom -
        70; // 軸・凡例用のスペース

    const barHeight = 30;

    const rowGap = 10;

    /*
     * 年齢構成データを作成
     *
     * 3区分の合計を100%として計算。
     */
    const ageData =
        dataAll.map(d => {

            const ageTotal =
                d.young +
                d.work +
                d.elder;

            const young =
                ageTotal > 0
                    ? d.young / ageTotal * 100
                    : 0;

            const work =
                ageTotal > 0
                    ? d.work / ageTotal * 100
                    : 0;

            const elder =
                ageTotal > 0
                    ? d.elder / ageTotal * 100
                    : 0;

            return {
                ...d,
                ageTotal,
                youngPercent: young,
                workPercent: work,
                elderPercent: elder
            };
        });

    /*
     * 0～100%スケール
     */
    const ageScale =
        d3.scaleLinear()
            .domain([0, 100])
            .range([
                margin.left,
                viewport.width -
                margin.right
            ]);

    /*
     * タイトル
     */
    chartContainer
        .append("text")
        .attr(
            "class",
            "age-chart"
        )
        .attr(
            "x",
            margin.left
        )
        .attr(
            "y",
            25
        )
        .attr(
            "font-size",
            "13px"
        )
        .attr(
            "font-weight",
            "600"
        )
        .attr(
            "fill",
            "#64748b"
        )
        .text(
            "年齢3区分の構成比"
        );

    /*
     * 100%の背景
     */
    chartContainer
        .append("rect")
        .attr(
            "class",
            "age-chart"
        )
        .attr(
            "x",
            margin.left
        )
        .attr(
            "y",
            margin.top
        )
        .attr(
            "width",
            width
        )
        .attr(
            "height",
            1
        )
        .style(
            "fill",
            "#cbd5e1"
        );

    /*
     * 自治体ごとの行
     */
    const rows =
        chartContainer
            .selectAll(".age-row")
            .data(ageData, d => d.city)
            .join("g")
            .attr(
                "class",
                "age-row age-chart"
            )
            .attr(
                "transform",
                (d, i) =>
                    `translate(0,${
                        margin.top +
                        10 +
                        i *
                            (
                                barHeight +
                                rowGap
                            )
                    })`
            );

    /*
     * 自治体名
     */
    rows
        .append("text")
        .attr(
            "x",
            margin.left - 12
        )
        .attr(
            "y",
            barHeight / 2 + 5
        )
        .attr(
            "text-anchor",
            "end"
        )
        .attr(
            "font-size",
            d =>
                d.isTarget
                    ? "13px"
                    : "12px"
        )
        .attr(
            "font-weight",
            d =>
                d.isTarget
                    ? "bold"
                    : "600"
        )
        .attr(
            "fill",
            d =>
                d.isTarget
                    ? "#0284c7"
                    : "#334155"
        )
        .text(d => d.city);

    /*
     * 3区分を描画
     */
    rows.each(function(d) {

        const row = d3.select(this);

        let current = 0;

        const categories = [
            {
                key: "youngPercent",
                value: d.youngPercent,
                label: ageLabels.young,
                color: ageColors.young,
                people: d.young
            },
            {
                key: "workPercent",
                value: d.workPercent,
                label: ageLabels.work,
                color: ageColors.work,
                people: d.work
            },
            {
                key: "elderPercent",
                value: d.elderPercent,
                label: ageLabels.elder,
                color: ageColors.elder,
                people: d.elder
            }
        ];

        categories.forEach(category => {

            const start = current;

            const end =
                current +
                category.value;

            row
                .append("rect")
                .attr(
                    "class",
                    "age-segment"
                )
                .attr(
                    "x",
                    ageScale(start)
                )
                .attr(
                    "y",
                    0
                )
                .attr(
                    "width",
                    Math.max(
                        0,
                        ageScale(end) -
                        ageScale(start)
                    )
                )
                .attr(
                    "height",
                    barHeight
                )
                .style(
                    "fill",
                    category.color
                )
                .style(
                    "opacity",
                    d.isTarget
                        ? 1
                        : 0.82
                )
                .style(
                    "stroke",
                    d.isTarget
                        ? "#0369a1"
                        : "#ffffff"
                )
                .style(
                    "stroke-width",
                    d.isTarget
                        ? 1.5
                        : 1
                )
                .datum({
                    city: d.city,
                    isTarget: d.isTarget,
                    category: category.label,
                    percent: category.value,
                    people: category.people
                });

            /*
             * 十分な幅がある場合は割合を表示
             */
            if (category.value >= 5) {

                row
                    .append("text")
                    .attr(
                        "class",
                        "age-percent"
                    )
                    .attr(
                        "x",
                        ageScale(
                            start +
                            category.value / 2
                        )
                    )
                    .attr(
                        "y",
                        barHeight / 2 + 5
                    )
                    .attr(
                        "text-anchor",
                        "middle"
                    )
                    .attr(
                        "font-size",
                        "11px"
                    )
                    .attr(
                        "font-weight",
                        "600"
                    )
                    .attr(
                        "fill",
                        category.key ===
                            "youngPercent"
                            ? "#0c4a6e"
                            : "#ffffff"
                    )
                    .text(
                        formatPercent(
                            category.value
                        )
                    );
            }

            current = end;
        });
    });

    /*
     * 凡例
     */
    const legend =
        chartContainer
            .append("g")
            .attr(
                "class",
                "age-chart"
            )
            .attr(
                "transform",
                `translate(${margin.left},${
                    viewport.height -
                    20
                })`
            );

    const legendData = [
        {
            key: "young",
            label: "15歳未満",
            color: ageColors.young
        },
        {
            key: "work",
            label: "15〜64歳",
            color: ageColors.work
        },
        {
            key: "elder",
            label: "65歳以上",
            color: ageColors.elder
        }
    ];

    legendData.forEach(
        (item, index) => {

            const group =
                legend
                    .append("g")
                    .attr(
                        "transform",
                        `translate(${
                            index * 130
                        },0)`
                    );

            group
                .append("rect")
                .attr(
                    "width",
                    12
                )
                .attr(
                    "height",
                    12
                )
                .attr(
                    "rx",
                    2
                )
                .style(
                    "fill",
                    item.color
                );

            group
                .append("text")
                .attr(
                    "x",
                    18
                )
                .attr(
                    "y",
                    10
                )
                .attr(
                    "font-size",
                    "11px"
                )
                .attr(
                    "fill",
                    "#475569"
                )
                .text(
                    item.label
                );
        }
    );
}

/* --- 年齢構成インタラクション --- */

function bindAgeInteractions() {

    chartContainer
        .selectAll(".age-segment")
        .on(
            "mousemove",
            function(event, d) {

                const containerRect =
                    document
                        .querySelector(
                            "#viewportContainer"
                        )
                        .getBoundingClientRect();

                tooltipContainer
                    .html(`
                        <div class="font-bold text-sm border-b border-slate-700 pb-1 mb-1 ${
                            d.isTarget
                                ? "text-sky-300"
                                : "text-slate-100"
                        }">
                            ${d.city}
                            ${
                                d.isTarget
                                    ? "★対象自治体"
                                    : ""
                            }
                        </div>

                        <div>
                            ${d.category}：
                            <strong>
                                ${formatPercent(
                                    d.percent
                                )}
                            </strong>
                        </div>

                        <div class="text-xs text-slate-300 mt-1">
                            ${formatValue(
                                d.people
                            )}人
                        </div>
                    `)
                    .style(
                        "top",
                        `${
                            event.clientY -
                            containerRect.top -
                            15
                        }px`
                    )
                    .style(
                        "left",
                        `${
                            event.clientX -
                            containerRect.left +
                            15
                        }px`
                    )
                    .style(
                        "opacity",
                        1
                    );

                d3.select(this)
                    .style(
                        "stroke",
                        "#0f172a"
                    )
                    .style(
                        "stroke-width",
                        2
                    );
            }
        )
        .on(
            "mouseout",
            function() {

                tooltipContainer
                    .style(
                        "opacity",
                        0
                    );

                d3.select(this)
                    .style(
                        "stroke",
                        d =>
                            d.isTarget
                                ? "#0369a1"
                                : "#ffffff"
                    )
                    .style(
                        "stroke-width",
                        d =>
                            d.isTarget
                                ? 1.5
                                : 1
                    );
            }
        );
}

/* =========================================================
   アプリ起動
   ========================================================= */

async function runSteps(steps) {

    for (const step of steps) {
        await step();
    }
}

async function initApp() {

    await runSteps([
        getWindowSize,
        initViewport,
        loadData,
        initControls,
        setPopulationScales,
        parsePopulationData,
        renderPopulationAxes,
        renderBees,
        bindInteractions
    ]);

    updateDimensionVisibility();
}

window.addEventListener(
    "resize",
    async () => {

        getWindowSize();

        if (state.chartMode === "population") {

            setPopulationScales();
            parsePopulationData();
            renderPopulationAxes();
            renderBees();

        } else {

            renderAgeComposition();
        }
    }
);

initApp().catch(error => {

    console.error(
        "エラーが発生しました:",
        error
    );

    alert(
        "エラーが発生しました: " +
        error.message
    );
});
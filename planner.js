(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const data = window.FTIAD_DATA;
  const details = window.studyDetails;
  if (!data || !window.FTIAD_SYLLABI || !details || !window.createStudyPlan) {
    byId("load-error").hidden = false;
    return;
  }
  const plan = window.createStudyPlan(data);
  const esc = details.escape;
  const courses = new Map(data.courses.map(course => [course.id, course]));
  const programLabels = { fintech: "ФТиАД", mlds: "ИИ", mldp: "МЦП", ipii: "ИПИИ" };
  const labels = {
    "1163626201": "Семинар наставника «ФТиАД»",
    "1163482342": "Семинар наставника «ФТиАД»",
    "1163623248": "Структурный анализ и визуализация сетей",
    "1163497984": "Байесовские методы в анализе данных",
    "course-project": "Курсовой проект",
    thesis: "Подготовка ВКР",
    defense: "Защита ВКР"
  };
  const groups = [
    { key: "required", label: "Обязательные" },
    { key: "autumn", label: "По выбору ФТиАД, блок 1" },
    { key: "spring", label: "По выбору ФТиАД, блок 2" },
    { key: "elective", label: "По выбору ФТиАД" },
    { key: "external", label: "Курсы других программ" },
    { key: "reference", label: "Для справки", hint: "Без зачёта в плане" }
  ];
  const board = byId("board");
  const viewport = byId("viewport");
  const period = byId("period");
  const program = byId("program");
  const query = byId("query");
  const drawer = byId("drawer");
  const content = byId("detail-content");
  const actions = byId("detail-actions");
  const status = byId("feedback");
  const modeButtons = document.querySelectorAll('[data-action="mode"]');
  const topicButtons = document.querySelectorAll('[data-action="topic"]');
  let mode = "all";
  let topic = "";
  let focusedModule = 0;
  let activeCourse = null;
  let trigger = null;
  const onlyExternalPlan = new Set();

  function normalize(value) {
    return value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();
  }

  function searchText(course) {
    const staff = [...(course.teachers || []), ...(course.pool?.teachers || [])];
    return normalize([
      course.title, labels[course.id], course.description, course.workload,
      data.programs[course.program], programLabels[course.program], course.program,
      ...staff.map(person => person.name), ...(course.topics || []), ...Object.values(course.topicDetails || {}), ...(course.tags || []),
      course.goal, ...(course.outcomes || []), ...(course.authors || []),
      ...(course.controls || []).map(control => [control.name, control.note].join(" "))
    ].filter(Boolean).join(" "));
  }
  const texts = new Map(data.courses.map(course => [course.id, searchText(course)]));
  const interests = { "MLOps": "mlops", "GPU": "gpu", "Агенты": "агент" };

  function matches(course, words) {
    if (mode === "plan" && !plan.isPlanned(course)) return false;
    if (program.value && course.program !== program.value) return false;
    if (focusedModule && !course.modules.some(m => m + 4 * (course.year - 1) === focusedModule)) return false;
    if (["spring", "three", "pool"].includes(period.value)) {
      if (course.year !== 1 || course.referenceOnly) return false;
      if (course.category === "required" ? !course.modules.some(m => m >= 3) : course.modules[0] < 3) return false;
      if (period.value !== "spring" && (course.category !== "external" || course.credits !== 3)) return false;
      if (period.value === "pool" && !course.pool) return false;
    } else if (period.value && course.year !== Number(period.value)) return false;
    const text = texts.get(course.id);
    return (!topic || text.includes(interests[topic])) && words.every(word => text.includes(word));
  }

  function groupOf(course) {
    if (course.referenceOnly) return "reference";
    if (course.category === "elective" && course.year === 1) {
      return course.modules[0] < 3 ? "autumn" : "spring";
    }
    return course.category;
  }

  function renderSummary(totals) {
    const summary = byId("summary");
    summary.innerHTML = `
      <span class="meter-text"><span>Черновик плана</span><strong>${totals.planned} <small>/ ${totals.target} ЗЕ</small></strong></span>
      <span class="meter" aria-hidden="true"><i style="width:${100 * (totals.target - totals.remaining) / totals.target}%"></i></span>
      <span class="meter-text"><span>Добрать</span><strong>${totals.remaining}</strong></span>
      <span class="meter-text"><span>Получено</span><strong>${totals.completed}</strong></span>
      ${totals.excess ? `<span class="over">+${totals.excess} ЗЕ сверх плана</span>` : ""}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    summary.setAttribute("aria-label", `Открыть расчёт. В черновике плана ${totals.planned} из ${totals.target}, добрать ${totals.remaining}, получено ${totals.completed}.`);
    byId("save-note").textContent = plan.storageAvailable
      ? "План хранится в этом браузере" : "Сохранение недоступно. План действует до обновления.";
    byId("save-note").classList.toggle("over", !plan.storageAvailable);
  }

  function axis(year, totals) {
    const moduleButtons = [1, 2, 3, 4].map(local => {
      const number = local + (year - 1) * 4;
      const title = `Показать курсы модуля ${local} на ${year}-м курсе`;
      return `<button type="button" data-action="module" data-value="${number}" id="module-${number}"
        aria-pressed="${focusedModule === number}" title="${title}">
        <span>${number} модуль</span>${year === 2 ? `<small>М${local} ВШЭ</small>` : ""}
      </button>`;
    }).join("");
    const { choice, excess } = totals;
    return `<header class="axis">
      <div class="year-row">
        <h2>${year} курс <span>${year === 1 ? "2026/27" : "2027/28"}</span></h2>
        ${year === 2 ? '<button data-action="sources" type="button" class="forecast">Модули ориентировочные</button>' : ""}
        <button type="button" data-action="credits" class="year-numbers">
          <span class="${excess ? "over" : totals.remaining ? "" : "done"}">${totals.planned} / ${totals.target} ЗЕ</span>
          <span>Выбор ${choice.planned}/${choice.target}, ${excess && !totals.remaining ? `сверх плана ${excess}` : `добрать ${totals.remaining}`}</span>
        </button>
      </div>
      <div class="terms"><span>${year * 2 - 1} семестр</span><span>${year * 2} семестр</span></div>
      <div class="modules">${moduleButtons}</div>
    </header>`;
  }

  function tile(course) {
    const id = esc(course.id);
    const name = esc(labels[course.id] || course.title);
    const title = esc(course.title);
    const selected = plan.isPlanned(course);
    const done = plan.isCompleted(course);
    const fixed = course.category === "required";
    const external = course.category === "external";
    const conflict = plan.conflict(course);
    const start = course.modules[0];
    const end = course.modules.at(-1) + 1;
    const tags = [];
    if (external) tags.push(programLabels[course.program]);
    tags.push(course.credits + " ЗЕ");
    if (done) tags.push("Получено");
    if (course.id === "course-project") tags.push("Защита");
    if (course.id === "thesis") tags.push("Аттестация");
    if (course.alternativeOnly) tags.push("Только замена");
    else if (external && !course.referenceOnly && !course.pool) tags.push("Уточнить");
    if (course.referenceOnly && external) tags.push(`${course.hostYear} курс`);
    const early = external && course.year === 1 && start < 3;
    const change = selected ? "Убрать из плана" : early ? "Учесть в плане" : "Добавить в план";
    const marker = fixed || course.referenceOnly || conflict
      ? `<span class="switch static" aria-hidden="true">${done ? "✓" : conflict ? "↗" : fixed ? "▪" : "·"}</span>`
      : `<button type="button" class="switch" id="toggle-${id}" data-action="select" data-id="${id}"
          aria-pressed="${selected}" aria-label="${change}. ${title}, ${course.year} курс" title="${change}">${selected ? "✓" : "+"}</button>`;
    if (conflict) tags.push(`В плане на ${conflict.year} курсе`);
    const modules = course.modules.join(", ");
    const timing = `${course.year} курс, модули ${modules}`;
    return `<article class="tile ${course.program}${fixed ? " fixed" : ""}${selected ? " chosen" : ""}${done ? " earned" : ""}${conflict ? " conflict" : ""}"
              data-course="${id}" style="grid-column:${start} / ${end}">
      ${marker}
      <button type="button" id="open-${id}" data-action="open" class="open" data-id="${id}"
        aria-label="${title}. ${timing}. ${tags.join(", ")}" title="${title} · ${timing}">
        <span class="name">${name}</span><span class="metadata">${tags.join('<i></i>')}</span>
      </button>
    </article>`;
  }

  function section(group, list, year, totals) {
    const block = totals.blocks.find(b => b.key === group.key);
    const external = group.key === "external";
    const onlyChosen = external && onlyExternalPlan.has(year) && mode === "all";
    const visible = onlyChosen ? list.filter(plan.isPlanned) : list;
    const counter = block ? `<button type="button" data-action="credits" class="group-score">
         ${group.key === "required" ? `${block.planned} / ${block.target}` : `Выбрано ${block.planned}`} ЗЕ
      </button>` : "";
    const toggle = external && mode === "all" ? `<button type="button" data-action="external" data-value="${year}" id="external-${year}" class="only" aria-pressed="${onlyChosen}">Только выбранные</button>` : "";
    let note = "";
    if (external) {
      if (year === 2) {
        note = "МагоЛего доступно только в модулях 1–3 второго года. Замены элективов требуют согласования. Набор курсов на 2027/28 пока не подтверждён.";
      } else {
        const autumn = list.some(c => c.modules[0] < 3) ? "Осенние старты только для учёта. " : "";
        note = autumn + "Зимой выбирай курсы с началом в М3 или М4. Замену электива согласуй с академическим руководителем.";
      }
    }
    if (group.key === "reference") note = "Для семинаров других программ показаны курс и модули их каталога 2026/27.";
    const groupTitle = `<div class="group-title">
       <h3>${group.label}</h3>${group.hint ? `<span>${group.hint}</span>` : ""}
       ${toggle}${counter}
    </div>`;
    let body;
    if (external) {
      const sections = [
        ["Есть карточка МагоЛего 2026/27", c => !c.alternativeOnly && c.pool],
        ["Статус МагоЛего уточни у учебного офиса", c => !c.alternativeOnly && !c.pool],
        ["Только как замена электива по согласованию", c => c.alternativeOnly]
      ];
      body = sections.map(([label, matchesSection]) => {
        const subset = visible.filter(matchesSection);
        if (!subset.length) return "";
        subset.sort((a,b) => Number(!!b.recommended) - Number(!!a.recommended));
        return `<h4>${label} <span>${subset.length}</span></h4><div class="grid">${subset.map(tile).join("")}</div>`;
      }).join("") || '<p class="group-note">Пока ничего не выбрано. Отключи «Только выбранные», чтобы сравнить курсы.</p>';
    } else {
      if (group.key === "required") list.sort((a,b) => b.modules.length - a.modules.length);
      body = `<div class="grid">${list.map(tile).join("")}</div>`;
    }
    return `<section class="group ${group.key}">${groupTitle}${note ? `<p class="group-note">${note}</p>` : ""}${body}</section>`;
  }

  function render(resetScroll = false) {
    const totals = plan.totals();
    const words = normalize(query.value).split(/\s+/).filter(Boolean);
    const list = data.courses.filter(c => matches(c, words));
    renderSummary(totals);
    for (const button of modeButtons) button.setAttribute("aria-pressed", String(mode === button.dataset.value));
    for (const button of topicButtons) button.setAttribute("aria-pressed", String(topic === button.dataset.value));
    const hasFilter = !!(period.value || program.value || topic || focusedModule || words.length || mode !== "all" || onlyExternalPlan.size);
    byId("reset").hidden = !hasFilter;

    const years = [1,2].filter(year => list.some(c => c.year === year));
    byId("layout").hidden = years.length < 2;
    board.classList.toggle("single", years.length === 1);
    byId("empty").hidden = list.length !== 0;
    board.innerHTML = years.map(year => {
      const current = list.filter(c => c.year === year);
      const blocks = groups.map(group => {
        const part = current.filter(c => groupOf(c) === group.key);
        return part.length ? section(group, part, year, totals.years[year - 1]) : "";
      }).join("");
      return `<section class="year" data-year="${year}">${axis(year, totals.years[year - 1])}${blocks}</section>`;
    }).join("");
    if (resetScroll) {
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
      status.textContent = `Курсов на шкале с учётом обоих лет: ${board.querySelectorAll(".tile").length}`;
    }
  }

  function creditBreakdown() {
    const totals = plan.totals();
    const years = totals.years.map((year, i) => {
      const required = year.blocks.find(b => b.key === "required");
      const external = year.blocks.find(b => b.key === "external");
      const { choice } = year;
      const reference = year.blocks.filter(b => b.key !== "required")
        .map(b => `${esc(b.label.replace(" · ", ", "))} (${b.target} ЗЕ)`).join(" + ");
      return `<section><h3>${i+1} курс, ${year.planned} из ${year.target} ЗЕ</h3>
        <ul class="ledger">
          <li><span>Обязательные</span><strong>${required.planned} / ${required.target} ЗЕ</strong></li>
          <li><span>По выбору</span><strong>${choice.planned} / ${choice.target} ЗЕ</strong>
            <small>ФТиАД ${choice.planned - external.planned} ЗЕ + другие программы ${external.planned} ЗЕ</small></li>
          <li><span>Добрать</span><strong>${year.remaining} ЗЕ</strong></li>
          ${year.excess ? `<li class="over"><span>Сверх плана за год</span><strong>${year.excess} ЗЕ</strong></li>` : ""}
          <li><span>Получено</span><strong>${year.completed} ЗЕ</strong></li>
        </ul>
        <p>По учебному плану без замен выбирают ${reference}.</p></section>`;
    }).join("");
    return `<h2 id="detail-title">В плане ${totals.planned} из ${totals.target} ЗЕ</h2>
      <p>В черновике элективы ФТиАД и курсы других программ суммируются за каждый год. Лишние кредиты не заменяют обязательные предметы и не переносятся между годами.</p>
      <p class="advisory">МагоЛего остаётся обязательным. Согласуй с академическим руководителем замену элективов и уточни в учебном офисе, какие кредиты зачтут в индивидуальный учебный план.</p>
      ${years}
      <p>ЗЕ — зачётная единица. Обязательные предметы уже в плане. Полученные кредиты отмечай вручную в карточках.</p>
      <p>В первом году обязательны 24 ЗЕ по дисциплинам, 6 за семинар и 6 за курсовой проект. Во втором году 9 ЗЕ за дисциплины, 9 за семинар, 18 за подготовку ВКР и 3 за её защиту.</p>
      ${details.sources(data.selectionSources)}`;
  }

  function guidance() {
    return `<h2 id="detail-title">Как собрать план</h2>
      <p>Нажми на название, чтобы посмотреть программу и оценивание. Плюс слева добавляет курс, галочка убирает его. Квадратом отмечены обязательные дисциплины.</p>
      <section><h3>Весна 2027</h3>
        <p>Из 60 ЗЕ первого курса 36 уже в обязательной части. Если осенью выбрал 12 ЗЕ, на весну останется 12. В базовом плане это 9 ЗЕ элективов ФТиАД и 3 ЗЕ МагоЛего за первый год.</p>
        <p>Пример с заменами на весну. «Промышленная разработка AI-агентов», «Введение в MLOps», «GPU» программы «Искусственный интеллект» и «Интеллектуальные агентные системы на базе языковых моделей» дают по 3 ЗЕ. Уточни, какой предмет пойдёт в МагоЛего, и согласуй замены с академическим руководителем.</p>
        <p>Для сравнения внешних курсов выбери «Весна, 3 ЗЕ с карточкой МагоЛего». Среди вариантов есть GPU, введение в MLOps и агентные системы на базе языковых моделей.</p>
      </section>
      <section><h3>Подача заявки</h3>
        <p>Предпросмотр открывается 14 декабря 2026 года в 10:50. Первая волна 15 декабря, вторая с МагоЛего 18 декабря. Обе с 10:50 до 23:59 по Москве.</p>
        <p>Локальный план не отправляет заявки. В <a href="https://smartway.hse.ru/" target="_blank" rel="noopener noreferrer">SmartWay</a> проверь допуск, места и группу. Для альтернативных дисциплин нужны согласование академического руководителя и доступ через учебный офис.</p>
      </section>
      <section><h3>Шкала</h3>
        <p>Горизонтальная полоса занимает модули из карточки курса. Нажми на заголовок модуля для отбора. Второе нажатие вернёт остальные модули.</p>
        <p>На втором курсе модули 5–8 соответствуют модулям 1–4 учебного года в ВШЭ. МагоЛего можно брать только в первых трёх модулях второго года.</p>
      </section>
      ${details.sources(data.selectionSources)}`;
  }

  function provenance() {
    return `<h2 id="detail-title">Источники и ограничения</h2>
      <p>Сведения проверены 12 декабря 2026 года. Названия и кредиты ФТиАД взяты из двухлетнего плана набора 2026. Состав второго года подтверждён этим планом. Размещение по модулям пока ориентировочное, по рабочему плану предыдущего набора.</p>
      <p>Внешние варианты собраны из трёх указанных каталогов 2026/27. Один предмет может быть показан в обоих годах, но выбрать его можно один раз. Для осени первого курса можно учесть прошлый выбор.</p>
      <p>Описания, темы и условия работ изложены по открытым программам ВШЭ. В карточках есть ссылки на соответствующие разделы оригинала. Период у формулы относится к аттестации. Условия будущего года могут измениться.</p>
      <p>У 54 дисциплин нашлась связанная карточка МагоЛего за 2026/27. Сверены название, кредиты и преподаватели либо содержание. Период взят из карточки исходной программы. Личный список и места видны в SmartWay. Для остальных вариантов статус и зачёт требуют подтверждения.</p>
      <p>Синим обозначен ФТиАД, сиреневым ИПИИ, бирюзовым МЦП, золотистым ИИ. Список преподавателей и оценивание приводятся только при наличии открытых данных.</p>
      ${details.sources(data.sources)}`;
  }

  function show(button, heading, html, footer = "") {
    trigger = button;
    byId("drawer-heading").textContent = heading;
    content.innerHTML = html;
    actions.innerHTML = footer;
    actions.hidden = !footer;
    drawer.showModal();
    content.scrollTop = 0;
  }

  function refresh(course, focusId) {
    render();
    if (activeCourse) actions.innerHTML = details.actions(course, plan);
    const next = byId(focusId) || byId("open-" + course.id) || viewport;
    next.focus({preventScroll: true});
  }

  function reset() {
    query.value = program.value = period.value = topic = "";
    mode = "all";
    focusedModule = 0;
    onlyExternalPlan.clear();
    render(true);
    query.focus({preventScroll:true});
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const {action, id, value} = button.dataset;
    const course = courses.get(id);
    switch (action) {
      case "jump": {
        const target = byId(value);
        target.focus({preventScroll: true});
        target.scrollIntoView({block: "start"});
        return;
      }
      case "open":
        activeCourse = course;
        show(button, course.referenceOnly ? "Для справки" : `${course.year} курс / ${course.year === 1 ? "2026/27" : "2027/28"}`,
          details.body(course, data), details.actions(course, plan));
        return;
      case "select":
        if (plan.toggle(course)) {
          refresh(course, button.id);
          status.textContent = `${course.title}. ${plan.isPlanned(course) ? "В плане" : "Убрано из плана"}. Осталось выбрать ${plan.totals().remaining} ЗЕ.`;
        }
        return;
      case "credits": return show(button, "Кредиты", creditBreakdown());
      case "sources": return show(button, "ФТиАД", provenance());
      case "help": return show(button, "Памятка", guidance());
      case "reset": return reset();
      case "mode":
        mode = value;
        onlyExternalPlan.clear();
        break;
      case "topic":
        topic = topic === value ? "" : value;
        break;
      case "module":
        focusedModule = focusedModule === Number(value) ? 0 : Number(value);
        render(true);
        (byId(button.id) || byId("reset")).focus({preventScroll:true});
        return;
      case "external":
        if (!onlyExternalPlan.delete(Number(value))) onlyExternalPlan.add(Number(value));
        render();
        byId(button.id)?.focus({preventScroll:true});
        return;
      case "layout": {
        const large = board.classList.toggle("stacked");
        button.setAttribute("aria-pressed", String(large));
        button.querySelector("span").textContent = large ? "Рядом" : "Крупнее";
        button.title = large ? "Показать годы рядом" : "Показать годы друг под другом";
        viewport.scrollTop = 0;
        return;
      }
    }
    render(true);
  });

  drawer.addEventListener("change", event => {
    if (event.target.id !== "detail-complete" || !activeCourse) return;
    if (plan.setCompleted(activeCourse, event.target.checked)) {
      refresh(activeCourse, "detail-complete");
      status.textContent = `Получено ${plan.totals().completed} ЗЕ.`;
    }
  });
  byId("close").addEventListener("click", () => drawer.close());
  drawer.addEventListener("click", event => {
    if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
  });
  drawer.addEventListener("close", () => {
    activeCourse = null;
    const target = trigger?.isConnected ? trigger : byId(trigger?.id) || viewport;
    target.focus({preventScroll:true});
    trigger = null;
  });
  for (const input of [query, program, period]) {
    input.addEventListener(input === query ? "input" : "change", () => {
      focusedModule = 0;
      onlyExternalPlan.clear();
      render(true);
    });
  }
  render();
  byId("planner").hidden = false;
})();


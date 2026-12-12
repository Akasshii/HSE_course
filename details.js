(() => {
  "use strict";

  const categories = {
    required: "Обязательная дисциплина",
    elective: "Электив ФТиАД",
    external: "Курс другой программы",
  };
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const numberFormat = new Intl.NumberFormat("ru");

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
  }

  function link(label, url) {
    const text = escape(label);
    if (typeof url !== "string") return text;
    try {
      const { protocol, href } = new URL(url);
      if (["https:", "http:", "file:"].includes(protocol)) {
        return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      }
    } catch {
      return text;
    }
    return text;
  }

  function sources(sourceArray = []) {
    if (!sourceArray.length) return "";
    return `<ul class="sources-list">${sourceArray.map(({ label, url, note }) =>
      `<li>${link(label, url)}${note ? ` <small>${escape(note)}</small>` : ""}</li>`
    ).join("")}</ul>`;
  }

  function section(title, content, id = "") {
    const target = id ? ` id="${id}" tabindex="-1"` : "";
    return `<section class="detail-block"${target}><h3>${title}</h3>${content}</section>`;
  }

  function fold(title, content) {
    return `<details class="fold"><summary>${escape(title)}</summary>${content}</details>`;
  }

  function original(url, anchor, label) {
    return `<div class="original">${link(label + " ↗", anchor ? url + "#" + anchor : url)}</div>`;
  }

  function paragraph(value) {
    return value ? `<p>${escape(value)}</p>` : "";
  }

  function items(values) {
    if (!values?.length) return "";
    return `<ul>${values.map((value) => `<li>${escape(value)}</li>`).join("")}</ul>`;
  }

  function teachers(values, fallback) {
    if (!values?.length) return paragraph(fallback);
    return `<ul class="teacher-list">${values.map(({ name, url, credentials }) =>
      `<li>${link(name, url)}${credentials ? ` <small>${escape(credentials)}</small>` : ""}</li>`
    ).join("")}</ul>`;
  }

  function moduleLabel(modules) {
    if (!modules.length) return "Модуль не указан";
    return modules.length === 1 ? `Модуль ${modules[0]}` : `Модули ${modules.join(", ")}`;
  }

  function modulePosition(course) {
    const modules = course.modules || [];
    if (course.year !== 2 || !modules.length || (course.referenceOnly && course.category === "external")) {
      return moduleLabel(modules);
    }
    const calendar = moduleLabel(modules.map((module) => module + 4));
    return `${calendar} на шкале (${modules.join(", ")} на 2-м курсе)`;
  }

  function externalInformation(course) {
    const pool = course.pool;
    const heading = pool ? "Связанная карточка МагоЛего 2026/27" : "МагоЛего 2026/27";
    const poolTeachers = course.teachers?.length
      ? "В обеих карточках указан один и тот же состав преподавателей."
      : "Преподавателей по карточке МагоЛего подтвердить не удалось.";
    const poolDetails = pool
      ? paragraph(Number.isFinite(pool.hours) ? `Контактные часы по карточке МагоЛего — ${numberFormat.format(pool.hours)} ч.` : "")
        + teachers(pool.teachers, poolTeachers)
      : "<p>Для этой дисциплины не удалось подтвердить наличие карточки МагоЛего 2026/27.</p>";
    const smartWay = course.referenceOnly ? "" : `<p>Проверь доступность курса для своей группы и условия записи в ${link("SmartWay", "https://smartway.hse.ru/")}. По инструкции ВШЭ для заявки на курс вне доступного списка нужно согласование академического руководителя и доступ к разделу «Альтернативные дисциплины» через учебный офис.</p>`;
    return section(heading, poolDetails + smartWay);
  }

  function earlyExternal(course) {
    return course.category === "external" && course.year === 1 && course.modules?.some((module) => module < 3);
  }

  function advisories(course) {
    const external = course.category === "external";
    if (course.referenceOnly && external) {
      return `<p class="advisory">Данные ${escape(course.hostYear)}-го курса исходной программы за 2026/27. Дисциплина вне личного плана ФТиАД.</p>`;
    }

    const messages = [];
    if (course.referenceOnly) messages.push("Рабочий план 2026/27 для набора 2025. Дисциплина вне учебного плана набора 2026.");
    if (course.year === 2 && !course.referenceOnly) {
      messages.push("Модули и состав преподавателей на 2027/28 предварительные. Ориентиром служат сведения за 2026/27.");
    }
    if (course.alternativeOnly) {
      messages.push("Курс захватывает 4-й модуль второго года, поэтому для МагоЛего не подходит. В плане его можно примерить только как замену электива. Возможность замены и модули на 2027/28 нужно подтвердить.");
    } else if (external) {
      messages.push("В расчёт выбора за год входит весь объём курса. Если хочешь заменить им электив ФТиАД, согласуй замену с академическим руководителем.");
    }
    if (earlyExternal(course)) {
      messages.push("Курс уже начался. Его можно учесть в плане. Зимний выбор охватывает курсы с началом в третьем и четвёртом модулях.");
    }
    return messages.map((message) => `<p class="advisory">${message}</p>`).join("");
  }

  function gradeRow(grade) {
    return `<div class="grade-row">
      <div class="grade-period">${escape(grade.year)}, модуль ${escape(grade.module)}</div>
      ${grade.formula ? `<div class="formula">${escape(grade.formula)}</div>` : ""}
      ${paragraph(grade.note)}
      ${grade.url ? link("Материалы курса", grade.url) : ""}
    </div>`;
  }

  function assessment(course, source) {
    if (!source.assessments?.length) {
      return paragraph(course.grading || (course.syllabusUrl
        ? "В открытой карточке ВШЭ нет формулы итоговой оценки."
        : "Подтвердить формулу итоговой оценки не удалось."));
    }
    const secondYear = course.year === 2 && !course.referenceOnly;
    const targetYear = secondYear ? "2027/2028" : "2026/2027";
    const current = source.assessments.filter(g => g.year === targetYear);
    const shown = current.length ? current : source.assessments.filter(g => g.year === "2026/2027");
    const others = source.assessments.filter(g => !shown.includes(g));
    const notice = !current.length && secondYear ? "Условия на 2027/28 пока не опубликованы в этой карточке." : "";
    const label = shown.some(row => row.formula) ? '<p class="formula-caption">Формула из программы ВШЭ</p>' : "";
    return paragraph(notice) + label + shown.map(gradeRow).join("")
      + original(source.syllabusUrl, "intermediate_certification", "Аттестация на сайте ВШЭ")
      + (others.length ? fold("Другие периоды в программе", others.map(gradeRow).join("")) : "");
  }

  function controls(course, source) {
    if (!source.controls?.length) return "";
    const rows = source.controls.map(c => `<li>
      <div class="control-heading">
        <strong>${escape(c.name)}</strong>
        <span class="control-type${c.blocking ? " over" : ""}">${c.blocking ? "Блокирующий" : "Неблокирующий"}</span>
      </div>
      ${c.note ? paragraph(c.note) : '<p class="control-missing">В разделе «Элементы контроля» описания нет.</p>'}
    </li>`).join("");
    const blocking = source.controls.filter(c => c.blocking);
    const status = blocking.length
      ? `<p class="advisory">Блокирующий элемент — ${escape(blocking.map(c => c.name).join(", "))}.</p>`
      : "";
    let note = "";
    if (source !== course) {
      note = "Задания приведены из программы для набора 2026, где опубликована формула второго года. Список охватывает оба года.";
    } else if (source.assessments?.length > 1) {
      note = "Список общий для нескольких периодов. Состав оценки за нужный модуль указан выше.";
    }
    return section(`Задания и контроль (${source.controls.length})`, paragraph(note) + paragraph(source.controlsNote) + status
      + `<ul class="control-list">${rows}</ul>`
      + original(source.syllabusUrl, "controls", "Элементы контроля на сайте ВШЭ"), "course-controls");
  }

  function syllabus(course) {
    const sections = [];
    if (course.topics?.length) {
      const topics = course.topics.map((topic, index) => {
        const detail = course.topicDetails?.[index];
        return detail
          ? `<li><strong>${escape(topic)}</strong><small>${escape(detail)}</small></li>`
          : `<li>${escape(topic)}</li>`;
      }).join("");
      sections.push(section(`Темы курса (${course.topics.length})`,
        `<ol class="topic-list">${topics}</ol>` + original(course.syllabusUrl, "sections", "Содержание на сайте ВШЭ"), "course-topics"));
    }
    if (course.goal || course.outcomes?.length) {
      sections.push(fold("Цель и результаты обучения", paragraph(course.goal) + items(course.outcomes)
        + original(course.syllabusUrl, "objectives", "Цели и результаты на сайте ВШЭ")));
    }
    if (course.books?.length) {
      const books = course.books.map(group => `<h4>${escape(group.type)}</h4>${items(group.items)}`).join("");
      sections.push(fold("Литература", books + original(course.syllabusUrl, "library", "Список литературы ВШЭ")));
    }
    return sections.join("");
  }

  function jumps(course, source) {
    const targets = [["course-intro", "Описание"], ["course-grade", "Оценка"]];
    if (course.topics?.length) targets.push(["course-topics", "Темы"]);
    if (source.controls?.length) targets.push(["course-controls", "Задания"]);
    targets.push(["course-staff", "Преподаватели"]);
    return `<div class="detail-jumps">${targets.map(([id, label]) =>
      `<button type="button" data-action="jump" data-value="${id}">${label}</button>`).join("")}</div>`;
  }

  function body(course, data) {
    const external = course.category === "external";
    const category = course.referenceOnly ? "Справочная карточка" : categories[course.category];
    const credits = Number.isFinite(course.credits) ? `${numberFormat.format(course.credits)} з. е.` : "З. е. не указаны";
    const metadata = [category, credits, modulePosition(course), course.language].filter(Boolean);
    const program = section("Программа и преподаватели",
      paragraph(data.programs[course.program]) + paragraph(course.status) + paragraph(course.department)
      + (external && course.teachers?.length ? "<p>Преподаватели по карточке исходной программы 2026/27.</p>" : "")
      + teachers(course.teachers, "Состав преподавателей по карточке программы подтвердить не удалось.")
      + (course.authors?.length ? "<h4>Авторы программы дисциплины</h4>" + items(course.authors) : ""),
      "course-staff"
    );
    const schedule = items(course.schedule) + paragraph(course.scheduleNote);
    // У семинара ФТиАД формула для второго года набора 2026 опубликована в карточке первого года.
    const source = course.assessmentSource ? data.courses.find(c => c.id === course.assessmentSource) || course : course;
    const workload = paragraph(source.controls?.length ? "" : course.workload) + paragraph(course.prerequisites);

    return `
      <h2 id="detail-title">${escape(course.title)}</h2>
      <div class="detail-meta">${metadata.map((value) => `<span>${escape(value)}</span>`).join("")}</div>
      ${jumps(course, source)}
      <div class="course-intro" id="course-intro" tabindex="-1">
        ${course.alternativeOnly || course.referenceOnly ? advisories(course) : ""}
        ${paragraph(course.description || "В открытой карточке ВШЭ нет описания курса.")}
        ${course.syllabusUrl ? original(course.syllabusUrl, "", "Полная карточка ВШЭ за 2026/27") : ""}
        ${course.awards?.length ? `<div class="awards">Критерии, по которым ВШЭ отметила курс как лучший${items(course.awards)}</div>` : ""}
      </div>
      ${section("Как ставится оценка", assessment(course, source), "course-grade")}
      ${syllabus(course)}
      ${controls(course, source)}
      ${program}
      ${course.alternativeOnly || course.referenceOnly ? "" : advisories(course)}
      ${external ? externalInformation(course) : ""}
      ${schedule ? section("Дни и часы занятий", schedule) : ""}
      ${workload ? section("Нагрузка и подготовка", workload) : ""}
      ${course.notes?.length ? section("Примечания", items(course.notes)) : ""}
      ${section("Источники", sources(course.sources) || "<p>Ссылки на источники отсутствуют.</p>")}
    `;
  }

  function actions(course, plan) {
    if (course.referenceOnly) return "";

    const planned = plan.isPlanned(course);
    const id = escape(course.id);
    const conflict = plan.conflict(course);
    let selection = "";
    if (course.category !== "required") {
      if (!planned && conflict) {
        selection = `<p class="advisory">Эта дисциплина уже добавлена в план ${escape(conflict.year)}-го курса. Чтобы перенести её, сначала убери её из того года.</p>`;
      } else {
        const label = earlyExternal(course) ? "Учесть в плане" : "Добавить в план";
        selection = `<button type="button" data-action="select" data-id="${id}" id="detail-select" class="btn primary">${planned ? "Убрать из плана" : label}</button>`;
      }
    }

    if (!planned) return selection;
    const checked = plan.isCompleted(course) ? " checked" : "";
    const disabled = Number.isFinite(course.credits) ? "" : " disabled";
    return `${selection}<label class="completion-control">
      <input type="checkbox" id="detail-complete" data-id="${id}"${checked}${disabled}> Кредиты получены
    </label>`;
  }

  window.studyDetails = { body, actions, sources, escape };
})();

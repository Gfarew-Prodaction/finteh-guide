"use strict";

const $ = (selector) => document.querySelector(selector);
const element = (tag, value, className) => {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
};

const lessons = [
  {
    id: "boot",
    label: "Запуск бэкенда",
    title: "Сервер начинает слушать порт",
    body: [
      "Каждый экземпляр получает свой ID через uuid.uuid4(). После ввода порта создаётся локальный HTTP-сервер. Поток serve_forever() начинает принимать запросы, а главный поток регистрирует адрес на прокси.",
      "Если прокси отклоняет регистрацию или недоступен, бэкенд сообщает причину и закрывает порт. После успешной регистрации главный поток ждёт завершения серверного потока."
    ],
    sample: 'make run-backend\nВведите порт бэкенда: 8001\nВведите URL прокси: http://127.0.0.1:8000\nРегистрация прошла успешно. id сервера: <uuid>',
    file: "backend.py", from: "    server = make_server(", to: "    registered = False"
  },
  {
    id: "register",
    label: "Регистрация",
    title: "Прокси добавляет бэкенд в реестр",
    body: [
      "Прокси проверяет JSON, ID и HTTP-адрес. Он убирает пробелы по краям и завершающий слеш у адреса. Некорректные данные дают 400.",
      "Проверки дубликатов ID и URL, лимита в 10 и добавление выполняются под одним Lock. Поэтому две одновременные регистрации с одинаковым ID не могут обе пройти. У новой записи requests_count равен нулю."
    ],
    sample: 'POST /register\n{"id":"backend-a","url":"http://127.0.0.1:8001"}\n\n201 Created\n{"status":"registered","id":"backend-a"}',
    file: "proxy.py", from: "    with lock:", to: '    return jsonify({"status": "registered", "id": backend_id}), 201'
  },
  {
    id: "client",
    label: "Запрос клиента",
    title: "Клиент отправляет PING",
    body: [
      "Клиент запрашивает URL прокси и отправляет POST /handle. Параметр json= у Requests сериализует словарь и выставляет Content-Type: application/json.",
      "При ответе 200 клиент печатает словарь из JSON. При другом статусе он печатает код и текст. Ошибка соединения выводится через RequestException."
    ],
    sample: 'POST /handle HTTP/1.1\nContent-Type: application/json\n\n{"message":"PING"}',
    file: "client.py", from: '    proxy_url = input(', to: '    except requests.exceptions.RequestException as e:', extra: 1
  },
  {
    id: "select",
    label: "Выбор сервера",
    title: "Меньший счётчик даёт приоритет",
    body: [
      "Если A получил два запроса, а B — один, прокси выбирает B. Когда значения равны, random.choice выбирает из всех бэкендов с минимумом. Счётчик растёт до отправки, поэтому следующая параллельная обработка увидит обновлённое значение.",
      "Счётчик хранит число направленных попыток за время регистрации. Он не уменьшается после ответа. Два последовательных прохода по списку дают O(n) на один выбор."
    ],
    sample: 'До запроса       A = 2   B = 1\nВыбран B\nПосле выбора     A = 2   B = 2\nСледующий выбор  случайный среди A и B',
    file: "proxy.py", from: "        # Выбор и увеличение", to: "            selected['requests_count'] += 1"
  },
  {
    id: "forward",
    label: "Пересылка и ответ",
    title: "PONG приходит от выбранного сервера",
    body: [
      "Прокси отправляет на адрес бэкенда с путём /handle исходный HTTP-метод и байты тела. Он передаёт Content-Type. Бэкенд этой задачи возвращает фиксированный PONG со своим ID.",
      "Прокси возвращает клиенту тело, HTTP-статус и Content-Type из ответа бэкенда. Запрос выполняется вне блокировки, и другие обработчики могут одновременно работать с реестром."
    ],
    sample: 'HTTP/1.1 200 OK\nContent-Type: application/json\n\n{"message":"PONG","backend_id":"backend-a"}',
    file: "proxy.py", from: "        # Во время сетевого ожидания", to: "        except(requests.exceptions.ConnectionError", trim: 1
  },
  {
    id: "fail",
    label: "Отказ бэкенда",
    title: "После ошибки прокси пробует снова",
    body: [
      "Когда соединение отклонено или истекает таймаут, прокси исключает выбранный бэкенд под блокировкой. Цикл while True запускает новый выбор. Если записи закончились, прокси возвращает 503.",
      "Для исходящего запроса установлено timeout=5. Это таймаут подключения или ожидания данных при чтении. Последовательные попытки к нескольким бэкендам могут занять больше пяти секунд."
    ],
    sample: 'A: соединение недоступно → исключён из реестра\nB: 200 OK → клиент получает PONG\n\nКогда кандидатов нет:\n503 Service Unavailable\n{"error":"No backends registered"}',
    file: "proxy.py", from: "        except(requests.exceptions.ConnectionError", to: "                    backends.remove(selected)"
  },
  {
    id: "stop",
    label: "Остановка через Ctrl+C",
    title: "Бэкенд сам снимает регистрацию",
    body: [
      "Ctrl+C вызывает KeyboardInterrupt в главном потоке. Блок finally отправляет POST /unregister, если регистрация была подтверждена. Прокси удаляет запись по ID.",
      "Внутренний finally всегда останавливает сервер и закрывает сокет. Если прокси уже выключен, бэкенд сообщает об ошибке удаления и всё равно освобождает порт."
    ],
    sample: 'POST /unregister\n{"id":"backend-a"}\n\n200 OK\n{"message":"Unregistered"}',
    file: "backend.py", from: "    except KeyboardInterrupt:", to: "            server.server_close()"
  }
];

const sourceLines = Object.fromEntries(Object.entries(sourceFiles).map(([name, text]) => [
  name, text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n")
]));
const filenames = Object.keys(sourceFiles);
const pattern = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(False|True|None|and|as|def|else|except|finally|for|from|if|import|in|is|not|or|return|try|while|with)\b|\b(\d+)\b/g;

function renderCode(target, lines, start, highlight = []) {
  const rows = lines.map((line, index) => {
    const number = start + index;
    const row = element("span", "", "code-line");
    row.dataset.line = number;
    if (highlight.length && number >= highlight[0] && number <= highlight[1]) row.classList.add("selected");
    const count = element("span", number, "line-no");
    count.setAttribute("aria-hidden", "true");
    const content = element("span", "");
    let cursor = 0;
    for (const match of line.matchAll(pattern)) {
      content.append(line.slice(cursor, match.index));
      const kind = match[1] ? "comment" : match[2] ? "str" : match[3] ? "key" : "num";
      content.append(element("span", match[0], "tok-" + kind));
      cursor = match.index + match[0].length;
    }
    content.append(line.slice(cursor));
    row.append(count, content);
    return row;
  });
  target.replaceChildren(...rows);
}

function makeTabs(container, labels, panel, prefix, onSelect) {
  let active = 0;
  const buttons = labels.map((label, index) => {
    const button = element("button", label);
    button.type = "button";
    button.id = prefix + index;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(index));
    return button;
  });
  function select(index, focus = false, options) {
    active = index;
    buttons.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    panel.setAttribute("aria-labelledby", buttons[index].id);
    onSelect(index, options);
    if (focus) buttons[index].focus();
  }
  container.addEventListener("keydown", (event) => {
    const previous = ["ArrowLeft", "ArrowUp"].includes(event.key);
    const next = ["ArrowRight", "ArrowDown"].includes(event.key);
    if (!previous && !next && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") select(0, true);
    else if (event.key === "End") select(buttons.length - 1, true);
    else select((active + (previous ? -1 : 1) + buttons.length) % buttons.length, true);
  });
  container.replaceChildren(...buttons);
  select(0);
  return select;
}

let selectedFile;
let downloadUrl;
const selectFile = makeTabs($("#files"), filenames, $("#source-panel"), "file-", (index, range) => {
  selectedFile = filenames[index];
  const pre = $("#source-code");
  renderCode(pre, sourceLines[selectedFile], 1, range);
  pre.scrollTop = range ? pre.querySelector('[data-line="' + range[0] + '"]').offsetTop - pre.firstElementChild.offsetTop : 0;
  pre.scrollLeft = 0;
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = URL.createObjectURL(new Blob([sourceFiles[selectedFile]], {type: "text/plain;charset=utf-8"}));
  $("#download").href = downloadUrl;
  $("#download").download = selectedFile;
  $("#copy").textContent = "Копировать";
});

$("#copy").addEventListener("click", async () => {
  const filename = selectedFile;
  try {
    await navigator.clipboard.writeText(sourceFiles[filename]);
    $("#copy-message").textContent = "Скопирован файл " + filename;
    if (filename === selectedFile) $("#copy").textContent = "Скопировано";
  } catch {
    const range = document.createRange();
    range.selectNodeContents($("#source-code"));
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    $("#copy-message").textContent = "Текст выделен. Нажмите Ctrl+C или используйте кнопку скачивания.";
    $("#copy").textContent = "Текст выделен";
  }
});

function sourceExcerpt(file, first, last) {
  const jump = element("a", "Открыть в исходниках", "text-link");
  jump.href = "#sources";
  jump.setAttribute("aria-label", "Открыть в исходниках " + file + ", строки " + first + "–" + last);
  jump.addEventListener("click", () => selectFile(filenames.indexOf(file), false, [first, last]));
  const shell = element("div", "", "code-shell");
  const toolbar = element("div", "", "code-toolbar");
  toolbar.append(element("span", file + " · строки " + first + "–" + last, "filename"), jump);
  const code = element("pre", "", "code");
  code.tabIndex = 0;
  code.setAttribute("aria-label", "Фрагмент " + file);
  renderCode(code, sourceLines[file].slice(first - 1, last), first);
  shell.append(toolbar, code);
  return shell;
}

const selectLesson = makeTabs($("#steps"), lessons.map(({label}) => label), $("#lesson"), "step-", (index) => {
  const lesson = lessons[index];
  const lines = sourceLines[lesson.file];
  const from = lines.findIndex((line) => line.startsWith(lesson.from));
  const last = lines.findIndex((line, i) => i >= from && line.startsWith(lesson.to));
  const end = last + (lesson.extra || 0) - (lesson.trim || 0);
  if (from < 0 || last < 0) throw new Error("Фрагмент отсутствует: " + lesson.label);
  $("#lesson").replaceChildren(
    element("h3", lesson.title),
    ...lesson.body.map((text) => element("p", text)),
    element("pre", lesson.sample, "example"),
    sourceExcerpt(lesson.file, from + 1, end + 1)
  );
});

for (const link of document.querySelectorAll("[data-lesson]")) {
  link.addEventListener("click", () => {
    const index = lessons.findIndex(({id}) => id === link.dataset.lesson);
    selectLesson(index);
    $("#lesson").focus({preventScroll: true});
  });
}

interviewBlocks.forEach(({id, title, questions}, index) => {
  const block = element("section", "", "interview-block");
  block.id = "interview-" + id;
  const label = "Блок " + (index + 1);
  const link = element("a", label, "button small");
  link.href = "#" + block.id;
  link.setAttribute("aria-label", label + ". " + title);
  $("#interview-nav").append(link);
  const heading = element("h3", title);
  heading.id = block.id + "-title";
  block.setAttribute("aria-labelledby", heading.id);
  block.append(element("span", label, "eyebrow"), heading);
  for (const {question, answer, example, snippets} of questions) {
    const card = element("details", "", "interview-question");
    const content = element("div", "", "interview-answer");
    const scenario = element("p", "", "interview-example");
    scenario.append(element("strong", "Пример. "), document.createTextNode(example));
    content.append(element("p", answer), scenario, ...snippets.map((snippet) => sourceExcerpt(...snippet)));
    card.append(element("summary", question), content);
    block.append(card);
  }
  $("#interview-blocks").append(block);
});

let servers, sequence, requestNumber, entries, lastSelected;
const activeServers = () => servers.filter((server) => server.state !== "removed");
const serverName = (server) => "Бэкенд " + server.id;

function record(title, details, body) {
  entries.unshift({title, details, body});
  entries = entries.slice(0, 24);
  $("#events").replaceChildren(...entries.map((item) => {
    const entry = element("li", "");
    entry.append(element("b", item.title), document.createTextNode(item.details));
    if (item.body) entry.append(element("pre", item.body));
    return entry;
  }));
  $("#summary").textContent = title + ". " + details;
}

function status(text, kind = "neutral") {
  $("#last-status").className = "status " + kind;
  $("#last-status").textContent = text;
}

function addServer() {
  if (activeServers().length >= 10) return;
  sequence += 1;
  const id = sequence <= 26 ? String.fromCharCode(64 + sequence) : String(sequence);
  const server = {id, count: 0, state: "ready"};
  servers.push(server);
  return server;
}

function renderServers() {
  const states = {
    ready: ["Работает", "ok"],
    failed: ["Недоступен", "bad"],
    removed: ["Удалён", "neutral"]
  };
  const ordered = [...activeServers(), ...servers.filter((server) => server.state === "removed").slice(-2)];
  $("#servers").replaceChildren(...ordered.map((server) => {
    const card = element("article", "", "server" + (server.id === lastSelected ? " chosen" : ""));
    const [label, kind] = states[server.state];
    const heading = element("div", "", "server-name");
    heading.append(element("b", serverName(server)), element("span", label, "status " + kind));
    card.append(heading, element("span", "requests_count = " + server.count, "server-count"));
    if (server.state === "ready") {
      const actions = element("div", "", "server-actions");
      const fail = element("button", "Сбой", "button small");
      const stop = element("button", "Ctrl+C", "button small");
      fail.setAttribute("aria-label", "Имитировать сбой бэкенда " + server.id);
      stop.setAttribute("aria-label", "Остановить бэкенд " + server.id + " через Ctrl+C");
      fail.addEventListener("click", () => {
        server.state = "failed";
        status("Сбой", "bad");
        record(serverName(server) + " недоступен", "Запись ещё в реестре. При выборе прокси обнаружит отказ соединения.");
        renderServers();
        $("#send").focus();
      });
      stop.addEventListener("click", () => {
        server.state = "removed";
        status("200 OK", "ok");
        record("POST /unregister", serverName(server) + " снял регистрацию и закрыл порт.");
        renderServers();
        $("#send").focus();
      });
      actions.append(fail, stop);
      card.append(actions);
    }
    return card;
  }));
  $("#add").disabled = activeServers().length >= 10;
}

$("#add").addEventListener("click", () => {
  const server = addServer();
  if (!server) return;
  status("201 Created", "ok");
  record("POST /register", serverName(server) + " добавлен со счётчиком 0.");
  renderServers();
  if ($("#add").disabled) $("#send").focus();
});

$("#send").addEventListener("click", () => {
  requestNumber += 1;
  lastSelected = null;
  while (true) {
    const active = activeServers();
    if (!active.length) {
      status("503 Service Unavailable", "bad");
      record("Запрос " + requestNumber + " · 503", "В реестре нет бэкендов.", '{"error":"No backends registered"}');
      break;
    }
    const min = Math.min(...active.map((server) => server.count));
    const options = active.filter((server) => server.count === min);
    const chosen = options[Math.floor(Math.random() * options.length)];
    const reason = options.length === 1 ? "минимальный счётчик " + min : "случайный выбор среди " + options.map((server) => server.id).join(", ") + " при счётчике " + min;
    chosen.count += 1;
    if (chosen.state === "failed") {
      chosen.state = "removed";
      record("Запрос " + requestNumber + " · повторная попытка", serverName(chosen) + " выбран (" + reason + "), но соединение не удалось. Запись удалена.");
      continue;
    }
    lastSelected = chosen.id;
    status("200 OK", "ok");
    record("Запрос " + requestNumber + " · 200 OK", serverName(chosen) + " выбран (" + reason + "). Счётчик вырос до " + chosen.count + ".", JSON.stringify({message: "PONG", backend_id: chosen.id}));
    break;
  }
  renderServers();
});

function reset() {
  servers = [];
  sequence = 0;
  requestNumber = 0;
  entries = [];
  lastSelected = null;
  addServer();
  addServer();
  status("Ожидание");
  record("Готово к запросу", "A и B зарегистрированы. У обоих счётчик 0.");
  renderServers();
}

$("#reset").addEventListener("click", reset);
reset();

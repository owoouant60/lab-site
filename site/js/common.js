/*
 * 공통 스크립트: CSV 읽기, 데이터 확인, 화면 그리기 도구
 *
 * 관리자는 이 파일을 고치지 않아도 됩니다. 내용은 data/ 폴더의 CSV 3개만 고치세요.
 * 모든 페이지가 이 파일을 함께 씁니다. 페이지별 화면은 home.js, members.js,
 * projects.js, join.js가 그립니다.
 */
(() => {
  'use strict';

  /* ===============================================================
     1. CSV 파일과 칸 이름(제목 줄)
        제목 줄은 띄어쓰기를 무시하고 맞춥니다. ('관심분야'도 '관심 분야'로 인식)
        칸 순서는 바뀌어도 됩니다. multiline: 칸 안에서 줄을 바꿀 수 있는 칸
     =============================================================== */
  const TABLES = {
    lab: {
      file: 'data/lab.csv',
      label: '연구실 정보',
      columns: { name: '연구실 이름', intro: '한 줄 소개', leader: '길드장 이름', contact: '가입 문의 방법' },
      required: ['name'],
      multiline: ['intro'],
      toItem: labRow,
    },
    members: {
      file: 'data/members.csv',
      label: '구성원 정보',
      columns: {
        name: '이름', grade: '학년', status: '상태', interests: '관심 분야', skills: '잘하는 분야',
        projects: '참여 프로젝트', availability: '참여 의사', updated: '수정일',
      },
      required: ['name', 'status'],
      multiline: [],
      toItem: memberRow,
    },
    projects: {
      file: 'data/projects.csv',
      label: '프로젝트 정보',
      columns: {
        name: '프로젝트명', description: '설명', state: '상태', recruit: '모집 여부',
        skills: '필요한 역량', deadline: '마감일', updated: '수정일',
      },
      required: ['name', 'state'],
      multiline: ['description'],
      toItem: projectRow,
    },
  };

  /* ===============================================================
     2. 작은 도구: 글자 다듬기, 날짜
     =============================================================== */
  // 비교용: 띄어쓰기·대소문자를 무시한다 ('3D 프린팅' = '3D프린팅')
  const squash = (s) => String(s).replace(/\s+/g, '').toLowerCase();
  // 표시용: 겹친 띄어쓰기를 하나로
  const clean = (s) => String(s).replace(/\s+/g, ' ').trim();
  // 여러 줄 글(설명): 줄바꿈은 살리고 줄마다 앞뒤 공백 정리
  const cleanText = (s) => String(s).split(/\r\n|\r|\n/).map(clean).join('\n').trim();

  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const TODAY = localDate(new Date());

  // 2026-12-20, 2026.12.20, 2026/12/20, 2026. 12. 20. 을 모두 받아 2026-12-20으로 바꾼다
  function parseDate(value) {
    const m = /^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\s*\.?$/.exec(String(value).trim());
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const date = new Date(y, mo - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }

  const formatDate = (iso) => iso.replace(/-/g, '.');

  function daysFromToday(iso) {
    const [y1, m1, d1] = TODAY.split('-').map(Number);
    const [y2, m2, d2] = iso.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  // 한 칸에 여러 값: ';'로 나눈다 (실수로 쓴 쉼표·전각 기호도 나눔). 같은 값은 한 번만.
  function splitList(value) {
    const seen = new Set();
    const out = [];
    for (const part of String(value).split(/[;；,，]/)) {
      const v = clean(part);
      if (!v || seen.has(squash(v))) continue;
      seen.add(squash(v));
      out.push(v);
    }
    return out;
  }

  // 안내 문구에 되풀이해 보여 줄 값. '관리자 확인' 상자는 누구나 볼 수 있으므로
  // 메일 주소, 7자리 이상 이어진 숫자(학번 등), 전화번호(0으로 시작)처럼 보이는 값은 가리고, 긴 값은 앞부분만 보인다.
  // 날짜(2026-12-20, 2026.12.01~2026.12.20, 2026-12-20 18:00)는 숫자가 나뉘어 있어 가리지 않는다
  const PHONE_LIKE = /(^|\D)0\d{1,2}[-. )]{0,2}\d{3,4}[-. ]?\d{4}(?!\d)/;
  function shown(value) {
    const v = clean(value);
    if (!v) return '빈칸';
    if (v.includes('@') || /\d{7,}/.test(v) || PHONE_LIKE.test(v)) return '개인 정보일 수 있어 가림';
    const chars = Array.from(v);
    return chars.length > 20 ? `${chars.slice(0, 20).join('')}…` : v;
  }

  // 정해진 값 중 하나로 맞춘다. options = { 표준값: [다른 표기들] }
  function pick(value, options) {
    const k = squash(value);
    for (const [canon, others] of Object.entries(options)) {
      if (squash(canon) === k || others.some((o) => squash(o) === k)) return canon;
    }
    return null;
  }

  /* ===============================================================
     3. 글자 인코딩
        - 엑셀에서 "CSV UTF-8"이 아니라 그냥 "CSV"로 저장하면
          한글 윈도우에서는 CP949(EUC-KR)로 저장된다.
        - 메모장에서 "UTF-16 LE/BE"로 저장하면 파일 맨 앞 두 바이트에
          표시(BOM)가 붙는다: FF FE = UTF-16 LE, FE FF = UTF-16 BE.
        읽는 순서: 맨 앞 표시가 UTF-16이면 UTF-16으로 읽는다(표시는 지워짐).
        아니면 UTF-8로 읽다가 깨지면 EUC-KR로 다시 읽는다.
        UTF-8이 아닌 형식으로 읽으면 loadTable이 콘솔에 안내를 남긴다.
     =============================================================== */
  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16 LE' };
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16 BE' };
    }
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer), encoding: 'UTF-8' };
    } catch (notUtf8) {
      try {
        return { text: new TextDecoder('euc-kr').decode(buffer), encoding: 'EUC-KR(CP949)' };
      } catch (noEucKr) {
        return { text: new TextDecoder('utf-8').decode(buffer), encoding: 'UTF-8(일부 글자 깨짐)' };
      }
    }
  }

  /* ===============================================================
     4. CSV 읽기
        - 따옴표로 감싼 칸 안의 쉼표·줄바꿈·따옴표("")를 처리한다
        - 줄 번호는 엑셀 행 번호와 같게 센다 (제목 줄 = 1)
        - 따옴표가 잘못된 줄은 그 줄(시작한 줄)만 건너뛰고 다음 줄부터 다시 읽는다.
          닫는 따옴표 뒤에는 쉼표·줄바꿈·파일 끝만 올 수 있고,
          칸 안의 줄바꿈은 multilineTitles(설명 같은 긴 글 칸)에서만 받는다.
          그래야 따옴표 하나가 빠졌을 때 아래 멀쩡한 줄까지 삼키지 않는다.
     =============================================================== */
  function parseCsv(text, multilineTitles = []) {
    const records = [];
    const broken = [];
    const n = text.length;
    const multilineKeys = new Set(multilineTitles.map(squash));
    let multilineCols = null; // 제목 줄을 읽은 뒤 정한다 (칸 번호 모음)
    let i = 0;
    let no = 0;

    const nextLine = (from) => {
      let j = from;
      while (j < n && text[j] !== '\n' && text[j] !== '\r') j += 1;
      return j + (text[j] === '\r' && text[j + 1] === '\n' ? 2 : 1);
    };
    const endsCell = (from) => {
      let j = from;
      while (text[j] === ' ' || text[j] === '\t') j += 1;
      return j >= n || text[j] === ',' || text[j] === '\r' || text[j] === '\n';
    };

    while (i < n) {
      const start = i;
      const cells = [];
      let cell = '';
      let quoted = false;
      let bad = null;
      no += 1;

      while (i < n) {
        const ch = text[i];
        if (quoted) {
          if (ch === '"') {
            if (text[i + 1] === '"') {
              cell += '"';
              i += 2;
            } else if (!endsCell(i + 1)) {
              bad = '큰따옴표(")의 짝이 맞지 않습니다.';
              break;
            } else if (/[\r\n]/.test(cell) && multilineCols && !multilineCols.has(cells.length)) {
              // 엑셀에서 칸 안 줄바꿈(Alt+Enter)을 쓰면 여기에 온다. 엑셀에는 따옴표가 안 보이므로 줄바꿈을 먼저 안내한다
              bad = '칸 안에서 줄이 바뀌었습니다. 엑셀에서 Alt+Enter로 줄을 바꿨다면 줄바꿈을 지우고, 여러 값은 ;로 나눠 주세요. '
                + '고치면 바로 아래 줄에 대한 안내도 함께 없어집니다. (줄바꿈을 쓰지 않았다면 큰따옴표(")가 닫히지 않은 것입니다.)';
              break;
            } else {
              quoted = false;
              i += 1;
            }
          } else {
            cell += ch;
            i += 1;
          }
          continue;
        }
        if (ch === '"' && cell.trim() === '') {
          quoted = true;
          cell = '';
          i += 1;
        } else if (ch === ',') {
          cells.push(cell);
          cell = '';
          i += 1;
        } else if (ch === '\r' || ch === '\n') {
          i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
          break;
        } else {
          cell += ch;
          i += 1;
        }
      }

      if (quoted && !bad) bad = '큰따옴표(")가 닫히지 않았습니다.';
      if (bad) {
        broken.push({ no, message: bad });
        i = nextLine(start);
        continue;
      }
      cells.push(cell);
      records.push({ no, cells });
      if (!multilineCols && cells.some((c) => c.trim() !== '')) {
        multilineCols = new Set();
        cells.forEach((c, k) => { if (multilineKeys.has(squash(c))) multilineCols.add(k); });
      }
    }
    return { records, broken };
  }

  /* ===============================================================
     5. 줄 단위 확인
        꼭 필요한 값이 잘못되면 { skip: 이유 } → 그 줄을 건너뛴다
        덜 중요한 값이 잘못되면 notes에 적고, 그 값만 비운 채 표시한다
     =============================================================== */
  function dateField(value, title, notes, fallbackText) {
    if (!value) return '';
    const iso = parseDate(value);
    if (!iso) {
      notes.push(`${title}은 2026-12-20처럼 적어 주세요(지금: '${shown(value)}'). ${fallbackText || '날짜를 표시하지 않았습니다.'}`);
    }
    return iso || '';
  }

  function labRow(raw) {
    if (!raw.name) return { skip: '연구실 이름이 비어 있습니다.' };
    return { name: clean(raw.name), intro: cleanText(raw.intro), leader: clean(raw.leader), contact: clean(raw.contact) };
  }

  function memberRow(raw, notes) {
    if (!raw.name) return { skip: '이름이 비어 있습니다.' };
    const status = pick(raw.status, { 활동: ['활동중'], 졸업: ['졸업생'] });
    if (!status) return { skip: `상태는 '활동' 또는 '졸업'이어야 합니다(지금: '${shown(raw.status)}').` };
    if (status === '졸업') return { name: clean(raw.name), status };

    let grade = '';
    if (raw.grade) {
      const m = /^([1-9])\s*(학년)?$/.exec(raw.grade);
      if (m) grade = m[1];
      else notes.push(`학년은 1~4 같은 숫자로 적어 주세요(지금: '${shown(raw.grade)}'). 학년을 표시하지 않았습니다.`);
    }

    let availability = '';
    if (raw.availability) {
      availability = pick(raw.availability, { 가능: ['참여가능', 'o'], 어려움: ['참여어려움', '불가능', 'x'] }) || '';
      if (!availability) {
        notes.push(`참여 의사는 '가능' 또는 '어려움'으로 적어 주세요(지금: '${shown(raw.availability)}'). 참여 의사를 표시하지 않았습니다.`);
      }
    }

    return {
      name: clean(raw.name),
      status,
      grade,
      interests: splitList(raw.interests),
      skills: splitList(raw.skills),
      projects: splitList(raw.projects),
      availability,
      updated: dateField(raw.updated, '수정일', notes),
    };
  }

  function projectRow(raw, notes) {
    if (!raw.name) return { skip: '프로젝트명이 비어 있습니다.' };
    const state = pick(raw.state, { 진행: ['진행중'], 완료: ['종료'] });
    if (!state) return { skip: `상태는 '진행' 또는 '완료'여야 합니다(지금: '${shown(raw.state)}').` };

    let recruit = false;
    if (raw.recruit) {
      const r = pick(raw.recruit, {
        예: ['네', 'o', 'y', 'yes', '모집', '모집중'],
        아니오: ['아니요', 'x', 'n', 'no', '없음', '모집안함', '-'],
      });
      if (!r) notes.push(`모집 여부는 '예' 또는 '아니오'로 적어 주세요(지금: '${shown(raw.recruit)}'). 모집하지 않는 것으로 표시했습니다.`);
      recruit = r === '예';
    }

    const deadline = dateField(raw.deadline, '마감일', notes,
      "'마감일 확인 필요'로 표시했습니다. 고치기 전에는 날짜가 지나도 자동으로 마감되지 않습니다.");

    return {
      name: clean(raw.name),
      description: cleanText(raw.description),
      state,
      recruit: recruit && state === '진행', // 완료된 프로젝트는 모집하지 않는다
      skills: splitList(raw.skills),
      deadline,
      // 마감일을 적었는데 읽지 못함: 모집은 그대로 두되 '상시 모집'이 아니라 '마감일 확인 필요'로 보인다
      deadlineUnclear: Boolean(raw.deadline) && !deadline,
      updated: dateField(raw.updated, '수정일', notes),
    };
  }

  /* ===============================================================
     6. CSV 글 → 표시할 항목 목록
     =============================================================== */
  function buildTable(text, spec) {
    const issues = [];
    const { records, broken } = parseCsv(text, spec.multiline.map((key) => spec.columns[key]));
    broken.forEach((b) => issues.push({ no: b.no, message: `${b.message} 이 줄을 건너뛰었습니다.`, skipped: true }));

    const isBlank = (rec) => rec.cells.every((c) => c.trim() === '');
    const headerRec = records.find((rec) => !isBlank(rec));
    if (!headerRec) return { items: [], issues, error: `${spec.file} 파일에 내용이 없습니다.` };

    const header = headerRec.cells.map(squash);
    const index = {};
    for (const [key, title] of Object.entries(spec.columns)) {
      const at = header.indexOf(squash(title));
      if (at >= 0) index[key] = at;
    }
    const missing = spec.required.filter((key) => !(key in index)).map((key) => `'${spec.columns[key]}'`);
    if (missing.length) {
      return { items: [], issues, error: `${spec.file}의 제목 줄(첫 줄)에 꼭 있어야 하는 칸이 없습니다: ${missing.join(', ')}` };
    }
    for (const [key, title] of Object.entries(spec.columns)) {
      if (!(key in index)) {
        issues.push({ no: headerRec.no, message: `제목 줄에 '${title}' 칸이 없습니다. 이 칸은 비어 있는 것으로 봅니다.`, skipped: false });
      }
    }

    // 사이트가 쓰지 않는 칸: 화면에는 안 나오지만 CSV 파일은 누구나 내려받을 수 있다
    const known = new Set(Object.values(spec.columns).map(squash));
    const unusedCols = [];
    headerRec.cells.forEach((title, k) => {
      if (known.has(squash(title))) return;
      if (title.trim()) {
        issues.push({
          no: headerRec.no,
          message: `'${shown(title)}' 칸은 사이트가 쓰지 않는 칸입니다. 화면에는 안 나오지만 CSV 파일은 누구나 내려받을 수 있으니 이 칸을 지워 주세요. (연락처·학번 같은 개인 정보는 특히)`,
          skipped: false,
        });
      } else {
        unusedCols.push(k);
      }
    });

    const width = headerRec.cells.length;
    let filledUntitled = 0;
    const items = [];
    for (const rec of records) {
      if (rec.no <= headerRec.no || isBlank(rec)) continue;
      if (rec.cells.length > width && rec.cells.slice(width).some((c) => c.trim() !== '')) {
        issues.push({
          no: rec.no,
          message: `칸 수(${rec.cells.length}칸)가 제목 줄(${width}칸)보다 많습니다. 쉼표가 들어간 내용은 큰따옴표로 감싸야 합니다. 이 줄을 건너뛰었습니다.`,
          skipped: true,
        });
        continue;
      }
      if (unusedCols.some((k) => (rec.cells[k] || '').trim() !== '')) filledUntitled += 1;
      const raw = {};
      for (const key of Object.keys(spec.columns)) {
        raw[key] = key in index ? (rec.cells[index[key]] || '').trim() : '';
      }
      const notes = [];
      const item = spec.toItem(raw, notes);
      if (item.skip) {
        issues.push({ no: rec.no, message: `${item.skip} 이 줄을 건너뛰었습니다.`, skipped: true });
        continue;
      }
      notes.forEach((message) => issues.push({ no: rec.no, message, skipped: false }));
      item.row = rec.no;
      items.push(item);
    }
    if (filledUntitled) {
      issues.push({
        no: headerRec.no,
        message: `제목이 없는 칸에 값이 적힌 줄이 ${filledUntitled}개 있습니다. 화면에는 안 나오지만 CSV 파일로는 공개되니 그 값을 지워 주세요.`,
        skipped: false,
      });
    }
    issues.sort((a, b) => a.no - b.no);
    return { items, issues, error: null };
  }

  /* ===============================================================
     7. 불러오기
     =============================================================== */
  async function loadTable(key) {
    const spec = TABLES[key];
    const table = { key, file: spec.file, label: spec.label, items: [], issues: [], error: null };

    if (location.protocol === 'file:') {
      table.error = '파일을 직접 열면 데이터를 읽을 수 없습니다. README의 "내 컴퓨터에서 미리 보기"를 참고해 로컬 서버로 열어 주세요.';
      return table;
    }
    try {
      const res = await fetch(spec.file, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { text, encoding } = decode(await res.arrayBuffer());
      if (/^\s*<(!doctype|html)/i.test(text)) throw new Error('CSV 대신 웹 페이지가 왔습니다');
      if (encoding !== 'UTF-8') {
        console.warn(`[데이터] ${spec.file}: ${encoding} 형식으로 읽었습니다. 엑셀에서 "CSV UTF-8(쉼표로 분리)"로 저장하면 더 안전합니다.`);
      }
      Object.assign(table, buildTable(text, spec));
    } catch (err) {
      table.error = `${spec.file} 파일이 없거나 열 수 없습니다.`;
      console.error(`[데이터] ${spec.file}`, err);
    }
    return table;
  }

  // 이름으로 화면 속 위치 이름(id)을 만든다. 띄어쓰기는 '-', 같은 이름이 또 있으면 뒤에 -2, -3
  function makeId(prefix, name, used) {
    const base = `${prefix}-${clean(name).replace(/\s+/g, '-')}`;
    let id = base;
    for (let k = 2; used.has(id); k += 1) id = `${base}-${k}`;
    used.add(id);
    return id;
  }

  // 구성원의 '참여 프로젝트'와 projects.csv의 프로젝트를 이어 준다.
  // 프로젝트 쪽에서도 사람에게 갈 수 있게: 참여자 → 구성원 카드, 필요한 역량 → 그 분야 구성원
  function connect(members, projects) {
    const memberIds = new Set();
    members.items.forEach((m) => { m.id = makeId('member', m.name, memberIds); });
    const memberHref = new Map(members.items.map((m) => [m.name, `members.html#${encodeURIComponent(m.id)}`]));
    const fieldKeys = new Set();
    members.items.forEach((m) => [...m.interests, ...m.skills].forEach((f) => fieldKeys.add(squash(f))));

    const byName = new Map();
    const projectIds = new Set();
    projects.items.forEach((p) => {
      p.id = makeId('project', p.name, projectIds);
      p.href = `projects.html#${encodeURIComponent(p.id)}`;
      p.members = [];
      p.membersUnknown = Boolean(members.error); // 구성원 파일을 못 읽음: 참여자 '없음'이 아니라 '알 수 없음'
      if (!byName.has(squash(p.name))) byName.set(squash(p.name), p);
    });
    for (const m of members.items) {
      m.projectLinks = m.projects.map((name) => {
        const p = byName.get(squash(name));
        if (p) {
          p.members.push(m.name);
        } else if (!projects.error) {
          members.issues.push({
            no: m.row,
            message: `참여 프로젝트 '${shown(name)}'이(가) projects.csv에 없습니다. 프로젝트명과 똑같이 적었는지 확인해 주세요. (링크 없이 표시했습니다)`,
            skipped: false,
          });
        }
        return { text: name, href: p ? p.href : null };
      });
    }
    for (const p of projects.items) {
      p.memberLinks = p.members.map((name) => ({ text: name, href: memberHref.get(name) || null }));
      // 그 분야 구성원이 한 명도 없으면 링크를 걸지 않는다 (눌러도 아무도 안 나오므로)
      p.skillLinks = p.skills.map((s) => ({
        text: s,
        href: !members.error && fieldKeys.has(squash(s)) ? `members.html?field=${encodeURIComponent(s)}` : null,
      }));
    }
  }

  async function loadAll() {
    const [lab, members, projects] = await Promise.all(['lab', 'members', 'projects'].map(loadTable));

    // 졸업생은 어디에도 표시하지 않는다
    members.items = members.items.filter((m) => m.status === '활동');
    connect(members, projects);

    if (!lab.error && !lab.items.length) {
      lab.issues.push({
        no: 2,
        message: lab.issues.some((i) => i.skipped)
          ? '읽을 수 있는 내용 줄이 없어 연구실 이름·소개·길드장·문의 방법을 표시하지 못했습니다. 위 안내대로 둘째 줄을 고쳐 주세요.'
          : '내용 줄이 없습니다. 둘째 줄에 연구실 이름, 한 줄 소개, 길드장 이름, 가입 문의 방법을 적어 주세요.',
        skipped: false,
      });
    }
    if (lab.items.length > 1) {
      lab.issues.push({ no: lab.items[1].row, message: 'lab.csv는 첫 번째 내용 줄만 씁니다. 이 줄부터는 무시했습니다.', skipped: true });
    }
    for (const t of [lab, members, projects]) {
      t.issues.forEach((i) => console.warn(`[데이터] ${t.file} ${i.no}번째 줄: ${i.message}`));
    }
    return { lab, members, projects, info: lab.items[0] || null };
  }

  /* ===============================================================
     8. 화면 그리기 도구
        데이터는 모두 textContent로 넣는다 (CSV에 HTML이 섞여도 그대로 글자로 보임)
     =============================================================== */
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false || c === '') continue;
      el.append(c instanceof Node ? c : String(c));
    }
    return el;
  }

  const field = (title, content) => h('div', null, h('dt', null, title), h('dd', null, content));

  const badge = (text, kind) => h('span', { class: `badge badge--${kind}` }, text);

  // values: 글자 배열 또는 { text, href } 배열. match: 강조할 값(squash한 글자)
  function tagList(values, emptyText, match) {
    if (!values || !values.length) return h('span', { class: 'empty-value' }, emptyText);
    return h('ul', { class: 'tags' }, values.map((v) => {
      const item = typeof v === 'string' ? { text: v } : v;
      const cls = `tag${match && squash(item.text) === match ? ' tag--match' : ''}`;
      return h('li', null, item.href ? h('a', { class: cls, href: item.href }, item.text) : h('span', { class: cls }, item.text));
    }));
  }

  // 모집 상태: open(모집 중) / closed(마감일 지남) / none(모집 안 함)
  function recruitState(p) {
    if (!p.recruit) return 'none';
    if (p.deadline && p.deadline < TODAY) return 'closed';
    return 'open';
  }

  function deadlineText(p, state) {
    if (state === 'open') {
      if (p.deadlineUnclear) return '마감일 확인 필요';
      if (!p.deadline) return '상시 모집';
      const left = daysFromToday(p.deadline);
      return `${formatDate(p.deadline)} 마감 · ${left === 0 ? '오늘 마감' : `D-${left}`}`;
    }
    if (state === 'closed') return `${formatDate(p.deadline)} 모집 마감`;
    return '';
  }

  // 네모 상자 안에 넣을 짧은 날짜: 올해면 12.20, 다른 해면 27.01.15
  function shortDate(iso) {
    const [y, m, d] = iso.split('-');
    return y === TODAY.slice(0, 4) ? `${m}.${d}` : `${y.slice(2)}.${m}.${d}`;
  }

  // 마감까지 남은 날을 보여 주는 네모 상자 (모집하는 프로젝트만)
  function ddayBox(p) {
    const state = recruitState(p);
    if (state === 'none') return null;
    if (state === 'closed') return h('div', { class: 'dday dday--closed' }, '마감', h('small', null, shortDate(p.deadline)));
    if (p.deadlineUnclear) return h('div', { class: 'dday dday--check' }, '확인', h('small', null, '마감일'));
    if (!p.deadline) return h('div', { class: 'dday' }, '상시');
    const left = daysFromToday(p.deadline);
    return h('div', { class: 'dday' }, left === 0 ? '오늘' : `D-${left}`, h('small', null, shortDate(p.deadline)));
  }

  // 프로젝트 타일 (프로젝트 페이지). level: 제목 단계 (완료 목록 안에서는 h3)
  function projectCard(p, level = 'h2') {
    const state = recruitState(p);
    return h('article', { class: 'tile card', id: p.id },
      h('div', { class: 'card-head' },
        ddayBox(p),
        h('div', null,
          h(level, { class: 'card-title' }, p.name),
          h('div', { class: 'badges' },
            state === 'open' ? badge('모집 중', 'open') : null,
            state === 'closed' ? badge('모집 마감', 'closed') : null,
            badge(p.state === '진행' ? '진행 중' : '완료', 'state')))),
      state !== 'none' ? h('p', { class: 'card-sub' }, deadlineText(p, state)) : null,
      p.description ? h('p', { class: 'card-text' }, p.description) : null,
      h('dl', { class: 'fields' },
        field('필요한 역량', tagList(p.skillLinks || p.skills, '적혀 있지 않음')),
        field('참여자', tagList(p.memberLinks || p.members, p.membersUnknown ? '구성원 정보를 불러오지 못함' : '아직 없음'))),
      // 모집 중이면 참여 방법: 개인 연락처 대신 길드장을 거친다
      state === 'open'
        ? h('p', { class: 'card-cta' }, h('a', { href: 'join.html#contact' }, '참여하고 싶다면 길드장에게 연결 부탁하기 →'))
        : null,
      p.updated ? h('p', { class: 'card-foot' }, `정보 수정일 ${formatDate(p.updated)}`) : null);
  }

  // 프로젝트 한 줄 (홈의 '함께할 사람을 찾아요' 타일)
  function projectLine(p) {
    return h('li', null,
      h('a', { class: 'row', href: p.href },
        ddayBox(p),
        h('span', null,
          h('span', { class: 'row-title' }, p.name),
          p.skills.length ? h('span', { class: 'row-sub' }, p.skills.join(' · ')) : null)));
  }

  // 아바타 글자: 한글 세 글자 이상이면 뒤 두 글자(이름), 영문은 머리글자
  function initials(name) {
    const compact = name.replace(/\s+/g, '');
    if (/^[A-Za-z]/.test(compact)) {
      return name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    }
    const chars = Array.from(compact);
    return chars.length >= 3 ? chars.slice(-2).join('') : chars.join('');
  }

  // 분야별 사람 수 (관심 분야 + 잘하는 분야, 한 사람은 분야마다 한 번만 센다). 많은 순
  function fieldStats(members) {
    const map = new Map();
    for (const m of members) {
      const seen = new Set();
      for (const name of [...m.interests, ...m.skills]) {
        const key = squash(name);
        if (seen.has(key)) continue;
        seen.add(key);
        if (!map.has(key)) map.set(key, { name, key, count: 0 });
        map.get(key).count += 1;
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  }

  // 그 사람이 이 분야(squash한 글자)에 해당하는지
  const hasField = (m, key) => [...m.interests, ...m.skills].some((f) => squash(f) === key);

  function statusMessage(container, text, isError) {
    container.append(h('p', { class: `status-msg${isError ? ' status-msg--error' : ''}`, role: isError ? 'alert' : null }, text));
  }

  const loadErrorText = (table) => `${table.label}를 불러오지 못했습니다. ${table.error}`;

  // 글 속의 메일 주소·인터넷 주소를 누를 수 있는 링크로 바꾼다
  function linkify(text) {
    const out = [];
    const re = /((?:https?:\/\/|www\.)[^\s<>"'\u3131-\u318E\uAC00-\uD7A3]+)|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1]) {
        const url = m[1].replace(/[.,)\]]+$/, '');
        const href = /^www\./i.test(url) ? `https://${url}` : url;
        out.push(h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, url));
        last = m.index + url.length;
        re.lastIndex = last;
      } else {
        out.push(h('a', { href: `mailto:${m[2]}` }, m[2]));
        last = re.lastIndex;
      }
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  // 주소 끝의 #이름(예: #member-김예시)에 해당하는 타일로 이동해 테두리로 표시
  function showTarget() {
    if (!location.hash) return;
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch (badHash) {
      return; // '#%'처럼 잘못된 주소는 무시
    }
    const target = document.getElementById(id);
    if (!target) return;
    target.classList.add('is-target');
    requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
  }

  // 관리자용: 데이터 파일에서 고칠 곳 목록 (평소에는 접혀 있음)
  function showIssues({ lab, members, projects }) {
    const lines = [];
    for (const t of [lab, members, projects]) {
      if (t.error) lines.push(t.error.includes(t.file) ? t.error : `${t.file}: ${t.error}`);
      t.issues.forEach((i) => lines.push(`${t.file} ${i.no}번째 줄: ${i.message}`));
    }
    if (!lines.length) return;
    const slot = document.getElementById('data-issues') || document.querySelector('main');
    slot.append(h('details', { class: 'data-issues' },
      h('summary', null, `관리자 확인: 데이터 파일에서 고칠 곳 ${lines.length}개`),
      h('ul', null, lines.map((line) => h('li', null, line))),
      h('p', null, '사이트는 읽을 수 있는 줄만 표시하고 있습니다. 고치는 방법은 관리자 안내 문서(README)의 "문제가 생겼을 때"를 보세요.')));
  }

  // 머리글의 연구실 이름과 브라우저 탭 제목을 lab.csv 내용으로 채운다
  function applyLab(info) {
    if (!info) return;
    document.querySelectorAll('[data-lab-name]').forEach((el) => { el.textContent = info.name; });
    document.querySelectorAll('[data-lab-initial]').forEach((el) => { el.textContent = Array.from(info.name)[0] || ''; });
    const page = document.body.dataset.page;
    document.title = page ? `${page} · ${info.name}` : info.name;
  }

  // 페이지 시작: 데이터를 읽고 → 페이지 화면을 그리고 → 관리자 확인 상자를 붙인다
  function start(render) {
    loadAll().then((data) => {
      applyLab(data.info);
      try {
        render(data);
      } catch (err) {
        console.error('[화면] 그리는 중 오류', err);
        statusMessage(document.querySelector('main'), '화면을 그리는 중 문제가 생겼습니다. 잠시 뒤 다시 열어 주세요.', true);
      }
      showIssues(data);
    }).catch((err) => {
      console.error('[데이터] 불러오기 실패', err);
      statusMessage(document.querySelector('main'), '정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.', true);
    });
  }

  window.Lab = {
    TODAY,
    start,
    showTarget,
    h,
    field,
    badge,
    tagList,
    projectCard,
    projectLine,
    ddayBox,
    deadlineText,
    initials,
    fieldStats,
    hasField,
    recruitState,
    statusMessage,
    loadErrorText,
    linkify,
    squash,
    formatDate,
    // 아래는 점검용 (브라우저 콘솔에서 직접 확인할 때)
    parseCsv,
    buildTable,
    decode,
    TABLES,
  };
})();

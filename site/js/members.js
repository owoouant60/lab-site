/* 구성원: 활동 중인 구성원 타일, 분야·참여 의사로 걸러 보기
   주소에 ?field=로봇&avail=1 을 붙이면 그 조건으로 열린다 (홈의 막대·숫자 타일에서 씀) */
Lab.start(({ members, info }) => {
  const { h } = Lab;
  const list = document.getElementById('member-list');
  const select = document.getElementById('field-select');
  const availOnly = document.getElementById('avail-only');
  const count = document.getElementById('result-count');
  document.getElementById('member-filters').addEventListener('submit', (e) => e.preventDefault());

  list.replaceChildren();
  if (members.error) {
    Lab.statusMessage(list, Lab.loadErrorText(members), true);
    select.disabled = true;
    availOnly.disabled = true;
    return;
  }

  // 분야 목록: 사람이 많은 분야부터
  const stats = Lab.fieldStats(members.items);
  stats.forEach((f) => select.append(h('option', { value: f.key }, `${f.name} (${f.count}명)`)));

  const params = new URLSearchParams(location.search);
  const wanted = params.get('field');
  if (wanted && stats.some((f) => f.key === Lab.squash(wanted))) select.value = Lab.squash(wanted);
  availOnly.checked = params.get('avail') === '1';

  const leaderKey = info && info.leader ? Lab.squash(info.leader) : null;

  function memberCard(m, key) {
    return h('article', { class: 'tile card', id: m.id },
      h('div', { class: 'card-head' },
        h('div', { class: 'avatar', 'aria-hidden': 'true' }, Lab.initials(m.name)),
        h('div', null,
          h('div', { class: 'card-name' },
            h('h2', { class: 'card-title' }, m.name),
            Lab.squash(m.name) === leaderKey ? Lab.badge('길드장', 'leader') : null),
          m.grade ? h('p', { class: 'card-sub' }, `${m.grade}학년`) : null),
        m.availability === '가능' ? Lab.badge('참여 가능', 'available') : null,
        m.availability === '어려움' ? Lab.badge('참여 어려움', 'busy') : null),
      h('dl', { class: 'fields' },
        Lab.field('관심 분야', Lab.tagList(m.interests, '적혀 있지 않음', key)),
        Lab.field('잘하는 분야', Lab.tagList(m.skills, '아직 없음', key)),
        Lab.field('참여 프로젝트', Lab.tagList(m.projectLinks, '아직 없음'))),
      m.updated ? h('p', { class: 'card-foot' }, `정보 수정일 ${Lab.formatDate(m.updated)}`) : null);
  }

  function render() {
    const key = select.value;
    const onlyAvailable = availOnly.checked;
    const shown = members.items.filter((m) =>
      (!key || Lab.hasField(m, key)) && (!onlyAvailable || m.availability === '가능'));

    list.replaceChildren(...shown.map((m) => memberCard(m, key)));
    if (!members.items.length) {
      Lab.statusMessage(list, '아직 등록된 구성원이 없습니다.');
    } else if (!shown.length) {
      Lab.statusMessage(list, '조건에 맞는 구성원이 없습니다. 걸러 보기 조건을 바꿔 보세요.');
    }
    count.textContent = key || onlyAvailable
      ? `활동 중 ${members.items.length}명 중 ${shown.length}명`
      : `활동 중 ${members.items.length}명`;

    // 주소에 조건을 남겨 두면 뒤로 가기·링크 공유 때 같은 화면이 열린다
    const q = new URLSearchParams();
    if (key) q.set('field', stats.find((f) => f.key === key).name);
    if (onlyAvailable) q.set('avail', '1');
    history.replaceState(null, '', (q.toString() ? `?${q}` : location.pathname) + location.hash);
  }

  select.addEventListener('change', render);
  availOnly.addEventListener('change', render);
  render();

  // 프로젝트의 참여자 이름을 눌러 들어오면 그 사람 타일로 이동해 테두리로 표시
  Lab.showTarget();
});

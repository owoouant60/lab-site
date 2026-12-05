/* 프로젝트: 진행 중인 프로젝트 타일, 모집 중만 보기, 아래에 완료된 프로젝트
   주소에 ?open=1 을 붙이면 모집 중만 보이고, #project-프로젝트-이름 처럼 붙이면 그 프로젝트로 이동한다 */
Lab.start(({ projects }) => {
  const list = document.getElementById('project-list');
  const doneSection = document.getElementById('done-section');
  const doneList = document.getElementById('done-list');
  const openOnly = document.getElementById('open-only');
  const count = document.getElementById('result-count');
  document.getElementById('project-filters').addEventListener('submit', (e) => e.preventDefault());

  list.replaceChildren();
  if (projects.error) {
    Lab.statusMessage(list, Lab.loadErrorText(projects), true);
    openOnly.disabled = true;
    return;
  }

  // 진행 중인 프로젝트의 순서: 모집 중(마감이 가까운 순, 상시는 뒤) → 모집 안 함 → 모집 마감
  const rank = (p) => {
    const state = Lab.recruitState(p);
    if (state === 'open') return 0;
    if (state === 'none') return 1;
    return 2;
  };
  const running = projects.items
    .filter((p) => p.state === '진행')
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p)
      || (rank(a.p) === 0 ? (a.p.deadline || '9999').localeCompare(b.p.deadline || '9999') : 0)
      || a.i - b.i)
    .map((x) => x.p);
  const done = projects.items.filter((p) => p.state === '완료');
  const openCount = running.filter((p) => Lab.recruitState(p) === 'open').length;

  openOnly.checked = new URLSearchParams(location.search).get('open') === '1';

  function render() {
    const shown = openOnly.checked ? running.filter((p) => Lab.recruitState(p) === 'open') : running;
    list.replaceChildren(...shown.map((p) => Lab.projectCard(p)));
    if (!projects.items.length) {
      Lab.statusMessage(list, '아직 등록된 프로젝트가 없습니다.');
    } else if (openOnly.checked && !shown.length) {
      Lab.statusMessage(list, '지금 모집 중인 프로젝트가 없습니다. "모집 중만 보기"를 끄면 모든 프로젝트를 볼 수 있습니다.');
    } else if (!shown.length) {
      Lab.statusMessage(list, '지금 진행 중인 프로젝트가 없습니다.');
    }

    // 완료된 프로젝트: 따로 제목을 달아 아래에 (모집 중만 볼 때는 숨김)
    doneList.replaceChildren(...done.map((p) => Lab.projectCard(p, 'h3')));
    doneSection.hidden = openOnly.checked || !done.length;

    count.textContent = openOnly.checked
      ? `모집 중 ${shown.length}개`
      : `진행 중 ${running.length}개 · 모집 중 ${openCount}개${done.length ? ` · 완료 ${done.length}개` : ''}`;
    history.replaceState(null, '', (openOnly.checked ? '?open=1' : location.pathname) + location.hash);
  }

  openOnly.addEventListener('change', render);
  render();

  // 홈·구성원에서 프로젝트 이름을 눌러 들어오면 그 타일로 이동해 테두리로 표시
  Lab.showTarget();
});

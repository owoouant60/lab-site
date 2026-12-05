/* 프로젝트: 프로젝트 타일, 모집 중만 보기
   주소에 ?open=1 을 붙이면 모집 중만 보이고, #project-2 처럼 붙이면 그 프로젝트로 이동한다 */
Lab.start(({ projects }) => {
  const list = document.getElementById('project-list');
  const openOnly = document.getElementById('open-only');
  const count = document.getElementById('result-count');
  document.getElementById('project-filters').addEventListener('submit', (e) => e.preventDefault());

  list.replaceChildren();
  if (projects.error) {
    Lab.statusMessage(list, Lab.loadErrorText(projects), true);
    openOnly.disabled = true;
    return;
  }

  // 보이는 순서: 모집 중(마감이 가까운 순, 상시는 뒤) → 진행 중 → 모집 마감 → 완료
  const rank = (p) => {
    const state = Lab.recruitState(p);
    if (state === 'open') return 0;
    if (p.state === '진행' && state === 'none') return 1;
    if (state === 'closed') return 2;
    return 3;
  };
  const sorted = projects.items
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p)
      || (rank(a.p) === 0 ? (a.p.deadline || '9999').localeCompare(b.p.deadline || '9999') : 0)
      || a.i - b.i)
    .map((x) => x.p);
  const openCount = sorted.filter((p) => Lab.recruitState(p) === 'open').length;

  openOnly.checked = new URLSearchParams(location.search).get('open') === '1';

  function render() {
    const shown = openOnly.checked ? sorted.filter((p) => Lab.recruitState(p) === 'open') : sorted;
    list.replaceChildren(...shown.map((p) => Lab.projectCard(p)));
    if (!sorted.length) {
      Lab.statusMessage(list, '아직 등록된 프로젝트가 없습니다.');
    } else if (!shown.length) {
      Lab.statusMessage(list, '지금 모집 중인 프로젝트가 없습니다. "모집 중만 보기"를 끄면 모든 프로젝트를 볼 수 있습니다.');
    }
    count.textContent = openOnly.checked
      ? `모집 중 ${shown.length}개`
      : `전체 ${sorted.length}개 · 모집 중 ${openCount}개`;
    history.replaceState(null, '', (openOnly.checked ? '?open=1' : location.pathname) + location.hash);
  }

  openOnly.addEventListener('change', render);
  render();

  // 홈에서 프로젝트 이름을 눌러 들어오면 그 타일로 이동해 테두리로 표시
  if (location.hash) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) {
      target.classList.add('is-target');
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  }
});

/* 홈: 연구실 소개, 숫자 타일, 모집 중인 프로젝트, 사람이 많은 분야, 가입 안내 */
Lab.start(({ lab, members, projects, info }) => {
  const { h } = Lab;
  const setStat = (id, n, unit) => document.getElementById(id).replaceChildren(String(n), h('small', null, unit));

  // 연구실 한 줄 소개
  const intro = document.getElementById('lab-intro');
  if (info) intro.textContent = info.intro;
  else if (lab.error) intro.textContent = Lab.loadErrorText(lab);

  // 모집 중인 프로젝트 (마감 전만). 마감이 가까운 것부터, 상시 모집은 뒤로
  const openBox = document.getElementById('open-projects');
  openBox.replaceChildren();
  if (projects.error) {
    Lab.statusMessage(openBox, Lab.loadErrorText(projects), true);
  } else {
    const open = projects.items
      .filter((p) => Lab.recruitState(p) === 'open')
      .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    setStat('stat-open', open.length, '개');
    setStat('stat-running', projects.items.filter((p) => p.state === '진행').length, '개');
    if (open.length) {
      openBox.append(h('ul', { class: 'rows' }, open.map(Lab.projectLine)));
    } else {
      Lab.statusMessage(openBox, '지금 모집 중인 프로젝트가 없습니다. 진행 중인 프로젝트는 프로젝트 페이지에서 볼 수 있습니다.');
    }
  }

  // 사람이 많은 분야 (상위 5개). 막대를 누르면 그 분야 구성원만 보기
  const barBox = document.getElementById('field-bars');
  barBox.replaceChildren();
  if (members.error) {
    Lab.statusMessage(barBox, Lab.loadErrorText(members), true);
  } else {
    setStat('stat-members', members.items.length, '명');
    setStat('stat-available', members.items.filter((m) => m.availability === '가능').length, '명');
    const top = Lab.fieldStats(members.items).slice(0, 5);
    if (top.length) {
      const max = top[0].count;
      barBox.append(h('ul', { class: 'bars' }, top.map((f) => h('li', null,
        h('a', { class: 'bar', href: `members.html?field=${encodeURIComponent(f.name)}`, 'aria-label': `${f.name} ${f.count}명` },
          h('span', null, f.name),
          h('span', { class: 'bar-track', 'aria-hidden': 'true' },
            h('span', { class: 'bar-fill', style: `width: ${Math.round((f.count / max) * 100)}%` })),
          h('span', { class: 'bar-count', 'aria-hidden': 'true' }, f.count))))));
    } else {
      Lab.statusMessage(barBox, '아직 등록된 분야가 없습니다.');
    }
  }

  // 가입 안내 타일에 길드장 이름
  if (info && info.leader) {
    document.getElementById('join-text').textContent =
      `가입 문의는 길드장(연구실 학생 대표) ${info.leader}에게 하면 됩니다. 신입이 처음 할 일도 정리해 두었어요.`;
  }
});

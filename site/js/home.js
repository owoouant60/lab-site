/* 홈: 연구실 소개, 지금 모집 중인 프로젝트, 다른 페이지로 가는 길 */
Lab.start(({ lab, members, projects, info }) => {
  // 연구실 한 줄 소개
  const intro = document.getElementById('lab-intro');
  if (info) intro.textContent = info.intro;
  else if (lab.error) intro.textContent = Lab.loadErrorText(lab);

  // 지금 모집 중인 프로젝트 (마감 전만). 마감이 가까운 것부터, 상시 모집은 뒤로
  const box = document.getElementById('open-projects');
  box.replaceChildren();
  let openCount = 0;
  if (projects.error) {
    Lab.statusMessage(box, Lab.loadErrorText(projects), true);
  } else {
    const open = projects.items
      .filter((p) => Lab.recruitState(p) === 'open')
      .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    openCount = open.length;
    if (open.length) {
      open.forEach((p) => box.append(Lab.projectCard(p, { compact: true })));
    } else {
      Lab.statusMessage(box, '지금 모집 중인 프로젝트가 없습니다. 진행 중인 프로젝트는 프로젝트 페이지에서 볼 수 있습니다.');
    }
  }

  // 둘러보기 카드에 숫자 넣기
  if (!members.error) {
    const available = members.items.filter((m) => m.availability === '가능').length;
    document.getElementById('count-members').textContent = `활동 중 ${members.items.length}명 · 참여 가능 ${available}명`;
  }
  if (!projects.error) {
    const running = projects.items.filter((p) => p.state === '진행').length;
    document.getElementById('count-projects').textContent = `진행 중 ${running}개 · 모집 중 ${openCount}개`;
  }
  if (info && info.leader) {
    document.getElementById('count-join').textContent = `가입 문의: 길드장 ${info.leader}`;
  }
});

/* 가입·신입 안내: 연구실 소개, 진행 중인 프로젝트, 길드장 문의처 (가입 방법·처음 할 일은 join.html에 적힌 문구) */
Lab.start(({ lab, projects, info }) => {
  const { h } = Lab;

  // 연구실이 하는 일: 한 줄 소개 + 진행 중인 프로젝트 이름
  const intro = document.getElementById('lab-intro');
  if (info) intro.textContent = info.intro;
  else if (lab.error) intro.textContent = Lab.loadErrorText(lab);

  const running = document.getElementById('running-projects');
  if (projects.error) {
    Lab.statusMessage(running, Lab.loadErrorText(projects), true);
  } else {
    const items = projects.items.filter((p) => p.state === '진행');
    if (items.length) {
      running.append(
        h('p', { class: 'tile-text' }, '지금 진행 중인 프로젝트:'),
        h('ul', { class: 'link-list' }, items.map((p) => h('li', null,
          h('a', { href: `projects.html#${p.id}` }, p.name),
          Lab.recruitState(p) === 'open' ? ' (모집 중)' : null))));
    }
  }

  // 가입 문의: 길드장 이름과 문의 방법 (메일 주소·인터넷 주소는 누를 수 있게)
  const leader = document.getElementById('leader-name');
  const way = document.getElementById('contact-way');
  if (info && info.leader) {
    leader.textContent = `길드장 ${info.leader}`;
  } else {
    leader.textContent = lab.error ? '문의처를 불러오지 못했습니다.' : '길드장 정보가 아직 없습니다.';
  }
  if (info && info.contact) way.replaceChildren(...Lab.linkify(info.contact));
  else if (info) way.textContent = '문의 방법이 아직 적혀 있지 않습니다.';
});

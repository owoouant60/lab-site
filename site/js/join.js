/* 가입·신입 안내: 연구실 소개, 진행 중인 프로젝트, 길드장 문의 (가입·연결 요청) (가입 방법·처음 할 일은 join.html에 적힌 문구) */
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
          h('a', { href: p.href }, p.name),
          Lab.recruitState(p) === 'open' ? ' (모집 중)' : null))));
    }
  }

  // 길드장 문의: 길드장 이름과 문의 방법 (메일 주소·인터넷 주소는 누를 수 있게)
  const leader = document.getElementById('leader-name');
  const way = document.getElementById('contact-way');
  // 파일을 못 열었거나 줄을 못 읽은 것('불러오지 못함')과, 아직 적지 않은 것('아직 없음')을 구분한다
  const unreadable = lab.error || (!info && lab.issues.some((i) => i.skipped));
  if (info && info.leader) {
    leader.textContent = `길드장 ${info.leader}`;
  } else if (unreadable) {
    leader.textContent = '문의처를 불러오지 못했습니다.';
  } else {
    leader.textContent = '길드장 정보가 아직 없습니다.';
  }
  if (info && info.contact) way.replaceChildren(...Lab.linkify(info.contact));
  else if (unreadable) way.textContent = '연구실 정보 파일을 읽지 못했습니다. 잠시 뒤 다시 열어 주세요.';
  else way.textContent = '문의 방법이 아직 적혀 있지 않습니다.';

  // 다른 페이지에서 join.html#contact 처럼 들어오면, 위쪽 내용을 다 채운 뒤에 그 상자로 다시 이동한다
  // (먼저 이동한 뒤 소개·프로젝트 목록이 채워지면 상자가 아래로 밀리기 때문)
  Lab.showTarget();
});

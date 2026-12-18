/* 학생 앱 */
(function () {
  'use strict';
  const $view = document.getElementById('view');
  const $title = document.getElementById('appTitle');
  const $back = document.getElementById('backBtn');
  const $tabbar = document.getElementById('tabbar');
  const { esc, nl2br } = UI;
  let me = null;      // 학생 본인 (학부모로 로그인하면 지금 보고 있는 자녀)
  let parent = null;  // 학부모로 로그인했을 때 학부모 정보

  const TITLES = { home: '홈', homework: '숙제', materials: '자료실', videos: '풀이영상', notices: '공지사항', scores: '성적', ask: '질문하기', reports: '선생님 리포트' };
  const TABS = {
    student: [['home', '🏠', '홈'], ['homework', '📝', '숙제'], ['materials', '📚', '자료실'], ['scores', '📊', '성적'], ['ask', '🙋', '질문']],
    parent: [['home', '🏠', '홈'], ['reports', '📨', '리포트'], ['homework', '📝', '숙제'], ['scores', '📊', '성적']],
  };
  let tabRole = null;
  function drawTabs(role) {
    if (tabRole === role) return;
    tabRole = role;
    const tabs = TABS[role];
    $tabbar.style.gridTemplateColumns = `repeat(${tabs.length}, 1fr)`;
    $tabbar.innerHTML = tabs.map(([k, icon, label]) => `
      <a href="#${k}" data-tab="${k}"><span class="ti">${icon}</span>${label}${
        k === 'homework' && role === 'student' ? '<i class="dot hidden" id="hwDot"></i>' : ''}${
        k === 'reports' ? '<i class="dot hidden" id="repDot"></i>' : ''}</a>`).join('');
  }

  /* ---------- 데이터 헬퍼 ---------- */
  const myAssignments = () => Store.where('assignments', (a) => Store.targets(a, me.classNames))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const myNotices = () => Store.where('notices', (n) => Store.targets(n, me.classNames))
    .sort((a, b) => (b.pinned - a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const myMaterials = () => Store.where('materials', (m) => Store.targets(m, me.classNames))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // 풀이영상은 '전체' 대상이 없음 — 내가 속한 반 것만
  const myVideos = () => Store.where('solution_videos', (v) => me.classNames.includes(v.className))
    .sort((a, b) => a.className.localeCompare(b.className) || a.book.localeCompare(b.book)
      || a.chapter.localeCompare(b.chapter, 'ko', { numeric: true }) || (a.createdAt || '').localeCompare(b.createdAt || ''));
  const myTests = () => Store.where('tests', (t) => Store.targets(t, me.classNames))
    .sort((a, b) => a.date.localeCompare(b.date));
  const mySub = (aid) => Store.submissionOf(aid, me.id);
  const hasScore = (s) => s && s.score !== null && s.score !== undefined;

  function hwStatus(a) {
    const s = mySub(a.id);
    if (!s) return UI.isOverdue(a.dueDate)
      ? '<span class="badge badge-danger">미제출</span>'
      : `<span class="badge badge-warn">${UI.dday(a.dueDate)}</span>`;
    if (UI.inClass(s)) return '<span class="badge badge-success">수업 확인</span>';
    if (s.status === 'checked') return '<span class="badge badge-success">확인완료</span>';
    return '<span class="badge badge-primary">제출완료</span>';
  }

  /* ---------- 라우팅 ---------- */
  function render() {
    const stu = Store.meStudent();
    parent = stu ? null : Store.meParent();
    if (parent) {
      const kids = Store.childrenOf(parent.id);
      me = kids.find((k) => k.id === lsGet('parent-child', null)) || kids[0] || null;
    } else me = stu;
    document.body.classList.toggle('logged-out', !stu && !parent);
    if (!stu && !parent) return renderLogin();

    const role = parent ? 'parent' : 'student';
    drawTabs(role);
    const R = parent ? parentRoutes : routes;
    const [route = 'home', param] = location.hash.slice(1).split('/');
    const view = R[route] ? route : 'home';
    $tabbar.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.tab === (view === 'videos' ? 'materials' : view)));
    $title.textContent = TITLES[view];
    $back.classList.toggle('hidden', !param);

    if (parent && !me) {
      $view.innerHTML = `<div class="card stack" style="text-align:center;margin-top:30px">
        <div style="font-size:36px">👪</div><b>연결된 학생이 아직 없어요</b>
        <p class="muted small">선생님께 자녀 연결을 요청해 주세요.</p></div>`;
      return;
    }
    if (parent) {
      document.getElementById('repDot')?.classList.toggle('hidden', !myReports().some((r) => !r.readAt));
    } else {
      document.getElementById('hwDot')?.classList.toggle('hidden',
        !myAssignments().some((a) => !mySub(a.id) && !UI.isOverdue(a.dueDate)));
    }
    R[view](param);
    UI.hydrateImages($view);
  }

  /* ---------- 로그인 (학생 / 학부모 탭) ---------- */
  let loginRole = null;
  function renderLogin() {
    if (!loginRole) loginRole = lsGet('login-role', 'student') === 'parent' ? 'parent' : 'student';
    const isP = loginRole === 'parent';
    $view.innerHTML = `
      <div class="login">
        <div class="logo">📘</div>
        <h2>${esc(Store.settings().academyName)}</h2>
        <p class="muted">${isP ? '학부모님 · 자녀 학습 현황과 선생님 리포트' : '학생 학습 관리 앱'}</p>
        <div class="login-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${!isP}" class="${isP ? '' : 'on'}" data-role="student">🎒 학생</button>
          <button type="button" role="tab" aria-selected="${isP}" class="${isP ? 'on' : ''}" data-role="parent">👪 학부모</button>
        </div>
        <form id="loginForm" class="card stack">
          <label class="field"><span>${isP ? '학부모 아이디' : '아이디'}</span>
            <input type="text" name="loginId" autocomplete="username" autocapitalize="off" required placeholder="${isP ? '선생님께 받은 학부모 아이디' : '선생님께 받은 아이디'}">
          </label>
          <label class="field"><span>비밀번호</span>
            <input type="password" name="pw" autocomplete="current-password" required>
          </label>
          <button class="btn btn-primary btn-block">${isP ? '학부모 로그인' : '로그인'}</button>
        </form>
        <p class="hint muted small">${isP ? '학부모 아이디는 자녀 아이디와 달라요. 모르면 선생님께 문의하세요.' : '아이디·비밀번호를 모르면 선생님께 문의하세요.'}</p>
        <div class="install-box" id="installBox">${Install.button()}</div>
      </div>`;
    Install.bind($view);
    $view.querySelectorAll('[data-role]').forEach((b) => b.onclick = () => {
      loginRole = b.dataset.role; lsSet('login-role', loginRole); renderLogin();
    });
    document.getElementById('loginForm').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      UI.busy(e.submitter, async () => {
        if (isP) {
          await Store.signIn(Store.parentEmail(f.loginId.value), f.pw.value);
          if (!Store.meParent()) {
            await Store.signOut();
            throw new Error('학부모 계정이 아니에요. 학생은 [학생] 탭에서 로그인해 주세요.');
          }
        } else {
          await Store.signIn(Store.studentEmail(f.loginId.value), f.pw.value);
          if (!Store.meStudent()) {
            await Store.signOut();
            throw new Error('학생 계정이 아니에요. 학부모님은 [학부모] 탭에서 로그인해 주세요.');
          }
        }
        // 카톡으로 받은 리포트 링크(#reports/..)로 들어왔으면 로그인 후 그 리포트로 바로 이동
        if (!location.hash.startsWith('#reports/')) location.hash = '#home';
        render();
      }, '로그인 중...');
    };
  }
  // 아이콘 설치 상태가 바뀌면 로그인 화면의 버튼만 갱신 (입력 중인 내용은 그대로)
  Install.onChange(() => {
    const box = document.getElementById('installBox');
    if (box) { box.innerHTML = Install.button(); Install.bind(box); }
  });

  /* ---------- 화면들 ---------- */
  const routes = {
    home() {
      const hw = myAssignments();
      const todo = hw.filter((a) => !mySub(a.id) && !UI.isOverdue(a.dueDate));
      const newFeedback = hw.filter((a) => mySub(a.id)?.status === 'checked').length;
      const notices = myNotices().slice(0, 3);
      const scored = myTests().map((t) => ({ t, s: Store.scoreOf(t.id, me.id) })).filter((x) => hasScore(x.s));
      const latest = scored[scored.length - 1];

      $view.innerHTML = `
        <section class="card hello">
          <h2>${esc(me.name)}님, 안녕하세요 👋</h2>
          <p>${esc(me.school)}${me.school ? ' · ' : ''}${esc(Store.classLabel(me))}</p>
          <div class="stats">
            <a href="#homework"><b>${todo.length}</b><span>남은 숙제</span></a>
            <a href="#homework"><b>${newFeedback}</b><span>받은 피드백</span></a>
            <a href="#scores"><b>${latest ? latest.s.score : '-'}</b><span>최근 점수</span></a>
          </div>
        </section>

        <section>
          <div class="section-label row between"><span>📝 해야 할 숙제</span><a href="#homework" class="small">전체보기</a></div>
          <div class="list">
            ${todo.length ? todo.slice(0, 3).map((a) => `
              <a class="list-item" href="#homework/${a.id}">
                <div class="grow"><div class="title ellipsis">${esc(a.title)}</div><div class="sub">마감 ${UI.fmtDate(a.dueDate)}</div></div>
                ${hwStatus(a)}
              </a>`).join('') : '<div class="empty">남은 숙제가 없어요 🎉</div>'}
          </div>
        </section>

        <section>
          <div class="section-label row between"><span>📢 공지사항</span><a href="#notices" class="small">전체보기</a></div>
          <div class="list">
            ${notices.length ? notices.map(noticeItem).join('') : '<div class="empty">공지가 없어요</div>'}
          </div>
        </section>

        ${latest ? `
        <section>
          <div class="section-label row between"><span>📊 최근 테스트</span><a href="#scores" class="small">전체보기</a></div>
          <a class="card row" href="#scores/${latest.t.id}">
            <div class="grow"><div style="font-weight:700">${esc(latest.t.title)}</div><div class="muted small">${UI.fmtDate(latest.t.date)}</div></div>
            <div class="score-pill">${latest.s.score}<span class="muted small"> / ${latest.t.maxScore}</span></div>
          </a>
        </section>` : ''}`;
    },

    homework(id) {
      if (id) return homeworkDetail(id);
      const all = myAssignments();
      const todo = all.filter((a) => !mySub(a.id));
      const done = all.filter((a) => mySub(a.id)).reverse();
      const item = (a) => `
        <a class="list-item" href="#homework/${a.id}">
          <div class="icon-box">${mySub(a.id) ? '✅' : '📝'}</div>
          <div class="grow"><div class="title ellipsis">${esc(a.title)}</div><div class="sub">마감 ${UI.fmtDate(a.dueDate)}${a.className === '전체' ? ' · 전체' : ''}</div></div>
          ${hwStatus(a)}
        </a>`;
      $view.innerHTML = `
        <div class="section-label">해야 할 숙제 ${todo.length}</div>
        <div class="list">${todo.length ? todo.map(item).join('') : '<div class="empty">모든 숙제를 제출했어요 🎉</div>'}</div>
        <div class="section-label">제출한 숙제 ${done.length}</div>
        <div class="list">${done.length ? done.map(item).join('') : '<div class="empty">아직 제출한 숙제가 없어요</div>'}</div>`;
    },

    materials(param) {
      const cat = param ? decodeURIComponent(param) : '전체';
      $back.classList.add('hidden');
      const all = myMaterials();
      const cats = ['전체', ...new Set(all.map((m) => m.category))];
      const list = cat === '전체' ? all : all.filter((m) => m.category === cat);
      $view.innerHTML = `
        <div class="chips">${cats.map((c) => `<a class="chip ${c === cat ? 'active' : ''}" href="#materials/${encodeURIComponent(c)}">${esc(c)}</a>`).join('')}${
          myVideos().length ? '<a class="chip chip-video" href="#videos">🎬 풀이영상</a>' : ''}</div>
        <div class="list">
          ${list.length ? list.map((m) => `
            <button class="list-item" data-download="${esc(m.fileId)}" data-name="${esc(m.fileName)}">
              <div class="icon-box">${UI.fileIcon(m.fileType, m.fileName)}</div>
              <div class="grow">
                <div class="title ellipsis">${esc(m.title)} ${UI.isNew(m.createdAt) ? '<span class="badge badge-new">N</span>' : ''}</div>
                <div class="sub ellipsis">${esc(m.category)} · ${UI.fmtDate(m.createdAt)} · ${UI.fmtSize(m.fileSize)}</div>
                ${m.description ? `<div class="sub ellipsis">${esc(m.description)}</div>` : ''}
              </div>
              <span class="chev">⬇</span>
            </button>`).join('') : '<div class="empty">자료가 없어요</div>'}
        </div>`;
    },

    // 부교재 풀이영상: 목록(교재별) → 단원 하나 = 번호 버튼들 → 누르면 그 문제 구간만 재생
    videos(id) {
      if (id) {
        const v = myVideos().find((x) => x.id === id);
        if (!v) { location.hash = '#videos'; return; }
        const clips = v.clips || [];
        const key = 'sv-seen-' + v.id;
        const seen = new Set(lsGet(key, []));
        const title = [v.book, v.chapter].filter(Boolean).join(' · ');
        $view.innerHTML = `
          <div class="card stack">
            <div>
              <div class="row wrap" style="gap:6px"><span class="badge">${esc(v.className)}</span></div>
              <h2 style="margin-top:8px">${esc(v.book)}</h2>
              ${v.chapter ? `<p class="muted">${esc(v.chapter)}</p>` : ''}
            </div>
            <p class="muted small">번호를 누르면 바로 아래에 그 문제 풀이가 펼쳐져요. 전체화면은 영상 오른쪽 아래 ⛶ 버튼. 본 번호는 초록색으로 표시돼요.</p>
            <div class="clip-grid">${clips.map((c, i) => `
              <button type="button" class="clip-btn ${seen.has(c.no) ? 'seen' : ''}" data-clip="${i}">${esc(c.no)}</button>`).join('')}</div>
            ${clips.length ? '' : '<div class="empty">아직 등록된 번호가 없어요</div>'}
          </div>`;
        // 번호를 누르면 그 번호가 있는 줄 바로 아래에 영상이 펼쳐짐 (같은 번호를 다시 누르면 접힘)
        const grid = $view.querySelector('.clip-grid');
        const btns = [...grid.querySelectorAll('[data-clip]')];
        let open = -1;
        const panel = document.createElement('div');
        panel.className = 'clip-panel';
        const rowEnd = (b) => btns.filter((x) => x.offsetTop === b.offsetTop).pop();
        const collapse = () => {
          open = -1;
          panel.remove(); panel.innerHTML = '';
          btns.forEach((x) => x.classList.remove('active'));
        };
        const show = (i) => {
          if (i === open) return collapse();
          open = i;
          const c = clips[i], b = btns[i];
          btns.forEach((x) => x.classList.toggle('active', x === b));
          panel.remove();               // 다른 줄로 옮길 때 자리를 먼저 비워야 줄 위치가 맞음
          rowEnd(b).after(panel);
          panel.innerHTML = `
            <div class="clip-video"><iframe src="${esc(UI.ytEmbed(c))}" title="${esc(title)} ${esc(c.no)}번 풀이"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
            <div class="clip-bar">
              <button type="button" class="btn btn-sm" data-step="-1" ${i === 0 ? 'disabled' : ''}>◀ 이전</button>
              <span class="grow"><b>${esc(c.no)}${/^\d+$/.test(c.no) ? '번' : ''}</b> <span class="muted small">${UI.fmtTime(c.start)}${c.end ? ' ~ ' + UI.fmtTime(c.end) : ' ~'}</span></span>
              <button type="button" class="btn btn-sm" data-step="1" ${i === clips.length - 1 ? 'disabled' : ''}>다음 ▶</button>
              <button type="button" class="btn btn-sm" data-close title="접기">▲</button>
            </div>`;
          panel.querySelectorAll('[data-step]').forEach((s) => { s.onclick = () => show(open + Number(s.dataset.step)); });
          panel.querySelector('[data-close]').onclick = collapse;
          seen.add(c.no); lsSet(key, [...seen]);
          b.classList.add('seen');
          // 영상이 화면 밖이면 보이게 (위의 번호 줄도 함께 보이도록)
          const r = panel.getBoundingClientRect();
          if (r.top < 60 || r.bottom > innerHeight - 70) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
        // (화면 크기가 바뀌어도 영상 위치는 옮기지 않음 — iframe 을 옮기면 영상이 처음부터 다시 로드되고,
        //  유튜브 전체화면 들어가기/나오기도 크기 변경으로 잡히기 때문)
        btns.forEach((b, i) => { b.onclick = () => show(i); });
        return;
      }
      const list = myVideos();
      const multi = me.classNames.length > 1;
      const groups = [];
      list.forEach((v) => {
        const k = (multi ? v.className + ' · ' : '') + v.book;
        let g = groups.find((x) => x.k === k);
        if (!g) groups.push(g = { k, rows: [] });
        g.rows.push(v);
      });
      $view.innerHTML = `
        <div class="chips"><a class="chip" href="#materials">📚 자료</a><a class="chip active" href="#videos">🎬 풀이영상</a></div>
        ${groups.length ? groups.map((g) => `
          <div class="section-label">${esc(g.k)}</div>
          <div class="list">${g.rows.map((v) => {
            const n = (v.clips || []).length;
            const seenN = new Set(lsGet('sv-seen-' + v.id, [])).size;
            return `
            <a class="list-item" href="#videos/${v.id}">
              <div class="icon-box">🎬</div>
              <div class="grow">
                <div class="title ellipsis">${esc(v.chapter || v.book)} ${UI.isNew(v.updatedAt || v.createdAt) ? '<span class="badge badge-new">N</span>' : ''}</div>
                <div class="sub ellipsis">문제 ${n}개${seenN ? ` · ${Math.min(seenN, n)}개 봄` : ''}</div>
              </div>
              <span class="chev">›</span>
            </a>`;
          }).join('')}</div>`).join('') : '<div class="empty">아직 올라온 풀이영상이 없어요</div>'}`;
    },

    notices(id) {
      if (id) {
        const n = Store.get('notices', id);
        if (!n) { location.hash = '#notices'; return; }
        $view.innerHTML = `
          <article class="card stack">
            <div class="detail-head">
              <div class="row wrap">${n.pinned ? '<span class="badge badge-danger">📌 중요</span>' : ''}<span class="badge">${esc(n.className)}</span></div>
              <h2 style="margin-top:8px">${esc(n.title)}</h2>
              <p class="muted small">${UI.fmtDateTime(n.createdAt)}</p>
            </div>
            <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
            <div class="detail-body">${nl2br(n.body)}</div>
          </article>`;
        return;
      }
      const list = myNotices();
      $view.innerHTML = `<div class="list">${list.length ? list.map(noticeItem).join('') : '<div class="empty">공지가 없어요</div>'}</div>`;
    },

    scores(id) {
      if (id) return scoreDetail(id);
      const all = myTests().map((t) => ({ t, s: Store.scoreOf(t.id, me.id), st: Store.testStats(t.id) }));
      // 여러 반을 듣는 학생은 반별로 나눠서 보여 줌
      const groups = me.classNames.length > 1
        ? me.classNames.map((c) => ({ c, rows: all.filter((r) => r.t.className === c) })).filter((g) => g.rows.length)
        : [{ c: '', rows: all }];
      if (!groups.length) groups.push({ c: '', rows: [] });
      $view.innerHTML = groups.map(({ c, rows }) => {
        const graded = rows.filter((r) => hasScore(r.s));
        return `
        ${c ? `<div class="section-label">📘 ${esc(c)}</div>` : ''}
        ${graded.length >= 2 ? `
        <section class="card chart">
          <div class="card-title">점수 추이${c ? ` · ${esc(c)}` : ''}</div>
          ${chartSVG(graded)}
          <div class="legend"><span><i style="background:var(--primary)"></i>${parent ? `${esc(me.name)} 점수` : '내 점수'}</span><span><i style="background:#b8bdc9"></i>반 평균</span></div>
        </section>` : ''}
        <div class="list">
          ${rows.length ? rows.slice().reverse().map(({ t, s, st }) => `
            <a class="list-item" href="#scores/${t.id}">
              <div class="grow">
                <div class="title ellipsis">${esc(t.title)}</div>
                <div class="sub">${UI.fmtDate(t.date)}${st.avg !== null ? ` · 반 평균 ${st.avg}` : ''}${t.unitIds.length ? ` · 범위: ${esc(Store.testUnits(t).map((u) => u.title).join(', '))}` : ''}</div>
                ${parent && Store.weakInTest(t, me.id).length ? `<div class="weak-badges" style="margin-top:4px">${UI.weakBadges(Store.weakInTest(t, me.id))}</div>` : ''}
              </div>
              ${hasScore(s)
                ? `<div class="score-pill">${s.score}<span class="muted small"> / ${t.maxScore}</span></div>`
                : '<span class="badge">채점중</span>'}
              <span class="chev">›</span>
            </a>`).join('') : '<div class="empty">아직 테스트 기록이 없어요</div>'}
        </div>`;
      }).join('');
    },

    /* ---------- 질문하기 (질문노트와 같은 서버, 풀이는 단계별로 열기) ---------- */
    ask(id) {
      if (id) return askDetail(id);
      if (ask.pending) return askWaiting();
      if (!ask.listLoaded && !ask.listLoading) loadAskList();
      const f = ask.form;
      const check = f.mode === 'check';
      const thumb = (x, i, kind) => `
        <div class="ask-thumb"><img src="${x.preview}" alt="">${kind === 'work' ? `<span class="n">${i + 1}</span>` : ''}
          <button type="button" class="x" data-ask-remove="${kind}" data-i="${i}" aria-label="지우기">×</button></div>`;
      $view.innerHTML = `
        <section class="card stack ask-form">
          <div class="ask-modes" role="radiogroup">
            <button type="button" class="${check ? '' : 'on'}" data-ask-mode="solve"><b>📷 풀이가 필요해요</b><small>단계별로 하나씩 열어 봐요</small></button>
            <button type="button" class="${check ? 'on' : ''}" data-ask-mode="check"><b>✏️ 내 풀이 봐 주세요</b><small>틀린 곳을 찾아 줘요</small></button>
          </div>
          <div>
            <div class="ask-label">문제 사진 <span class="muted small">한 문제만 크게</span></div>
            ${f.problem ? `<div class="ask-thumbs">${thumb(f.problem, 0, 'problem')}</div>` : `
            <label class="dropzone"><input type="file" accept="image/*" data-ask-pick="problem"><div class="big">📷</div><div style="font-weight:700">사진 찍기 / 선택</div></label>`}
          </div>
          ${check ? `
          <div>
            <div class="ask-label">내 풀이 사진 <span class="muted small">최대 3장</span></div>
            ${f.work.length ? `<div class="ask-thumbs">${f.work.map((w, i) => thumb(w, i, 'work')).join('')}
              ${f.work.length < 3 ? '<label class="ask-add"><input type="file" accept="image/*" multiple data-ask-pick="work">+<small>추가</small></label>' : ''}</div>` : `
            <label class="dropzone"><input type="file" accept="image/*" multiple data-ask-pick="work"><div class="big">✏️</div><div style="font-weight:700">풀이 사진 추가</div></label>`}
          </div>` : ''}
          <label class="field"><span>한마디 (선택)</span>
            <textarea id="askNote" rows="2" maxlength="500" placeholder="${check ? '예) 답이 3이 나왔는데 정답은 5래요' : '예) 21번이요. (나)조건을 모르겠어요'}">${esc(f.note)}</textarea>
          </label>
          <button class="btn btn-primary btn-block" id="askSubmit">${check ? '첨삭 받기' : '풀이 받기'}</button>
          <p class="muted small" style="text-align:center">AI 풀이도 틀릴 수 있어요. 이상하면 수업 시간에 꼭 물어보세요.</p>
        </section>

        <div class="section-label">내 질문 기록</div>
        <div class="list">
          ${ask.list.length ? ask.list.map(askItem).join('')
            : `<div class="empty">${ask.listLoading ? '불러오는 중...' : '아직 질문한 기록이 없어요'}</div>`}
        </div>`;

      $view.querySelectorAll('[data-ask-mode]').forEach((b) => b.onclick = () => { f.mode = b.dataset.askMode; render(); });
      $view.querySelectorAll('[data-ask-pick]').forEach((inp) => inp.onchange = () => askAddFiles(inp.dataset.askPick, [...inp.files]));
      $view.querySelectorAll('[data-ask-remove]').forEach((b) => b.onclick = () => {
        if (b.dataset.askRemove === 'problem') f.problem = null; else f.work.splice(+b.dataset.i, 1);
        render();
      });
      document.getElementById('askNote').oninput = (e) => { f.note = e.target.value; };
      document.getElementById('askSubmit').onclick = askSubmit;
    },
  };

  function noticeItem(n) {
    return `
      <a class="list-item" href="#notices/${n.id}">
        <div class="grow">
          <div class="title ellipsis">${n.pinned ? '📌 ' : ''}${esc(n.title)} ${UI.isNew(n.createdAt) ? '<span class="badge badge-new">N</span>' : ''}</div>
          <div class="sub">${UI.fmtDate(n.createdAt)}</div>
        </div>
        <span class="chev">›</span>
      </a>`;
  }

  /* ---------- 숙제 상세 + 제출 ---------- */
  function homeworkDetail(id) {
    const a = Store.get('assignments', id);
    if (!a) { location.hash = '#homework'; return; }
    const s = mySub(a.id);
    const canEdit = !s || s.status !== 'checked';

    $view.innerHTML = `
      <section class="card stack">
        <div class="detail-head">
          <div class="row wrap">${hwStatus(a)}<span class="muted small">마감 ${UI.fmtDate(a.dueDate)}</span></div>
          <h2 style="margin-top:8px">${esc(a.title)}</h2>
        </div>
        ${a.description ? `<div class="detail-body">${nl2br(a.description)}</div>` : ''}
      </section>

      ${s && UI.inClass(s) ? `
      <section class="card stack">
        <div class="card-title">숙제 확인</div>
        <p class="small">📋 수업 시간에 선생님이 숙제를 확인했어요.</p>
        ${s.feedback ? `<div class="feedback-box"><strong>선생님 피드백</strong>${nl2br(s.feedback)}</div>` : ''}
      </section>` : s ? `
      <section class="card stack">
        <div class="card-title">내 제출물 <span class="muted small" style="font-weight:500">${UI.fmtDateTime(s.submittedAt)}${UI.isLate(a.dueDate, s.submittedAt) ? ' · <span class="badge badge-warn">지각 제출</span>' : ''}</span></div>
        <div>${UI.fileList(s.files)}</div>
        ${s.note ? `<p class="small"><span class="muted">메모 ·</span> ${esc(s.note)}</p>` : ''}
        ${s.feedback ? `<div class="feedback-box"><strong>선생님 피드백</strong>${nl2br(s.feedback)}</div>` : ''}
        ${s.status === 'checked' && !s.feedback ? '<div class="feedback-box"><strong>선생님 확인 완료</strong>확인했어요 👍</div>' : ''}
      </section>` : ''}

      ${canEdit ? `
      <form class="card stack" id="submitForm">
        <div class="card-title">${s ? '다시 제출하기' : '숙제 제출하기'}</div>
        <label class="dropzone">
          <input type="file" name="files" multiple accept="image/*,.pdf,.hwp,.hwpx,.doc,.docx">
          <div class="big">📷</div>
          <div style="font-weight:700">사진 찍기 / 파일 선택</div>
          <div class="muted small">여러 장 선택 가능 · 이미지, PDF, 한글 파일</div>
        </label>
        <div class="picked" id="picked"></div>
        <label class="field"><span>선생님께 메모 (선택)</span>
          <textarea name="note" placeholder="예) 5번 문제가 어려웠어요" rows="2">${s ? esc(s.note) : ''}</textarea>
        </label>
        <button class="btn btn-primary btn-block">제출하기</button>
        ${s ? '<p class="muted small" style="text-align:center">다시 제출하면 이전 파일은 새 파일로 바뀌어요.</p>' : ''}
      </form>` : '<p class="muted small" style="text-align:center">선생님이 확인을 완료한 숙제예요.</p>'}`;

    const form = document.getElementById('submitForm');
    if (!form) return;
    const input = form.querySelector('input[type=file]');
    input.onchange = () => {
      document.getElementById('picked').innerHTML = [...input.files].map((f) =>
        `<div class="file-chip"><span>${UI.fileIcon(f.type, f.name)}</span><span class="ellipsis">${esc(f.name)}</span><span class="muted small">${UI.fmtSize(f.size)}</span></div>`).join('');
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const files = [...input.files];
      if (!files.length) return UI.toast('파일을 선택해주세요.', 'error');
      if (files.some((f) => f.size > 50 * 1024 * 1024)) return UI.toast('파일은 50MB 이하만 올릴 수 있어요.', 'error');
      UI.busy(e.submitter, async () => {
        const saved = await UI.saveFiles(files, `homework/${me.id}`);
        const patch = { files: saved, note: form.note.value.trim(), submittedAt: Store.nowISO(), status: 'submitted', feedback: '' };
        if (s) {
          const old = (s.files || []).map((f) => f.fileId);
          await Store.update('submissions', s.id, patch);
          await FileDB.remove(old);
        } else {
          await Store.insert('submissions', { assignmentId: a.id, studentId: me.id, ...patch });
        }
        UI.toast('제출했어요!');
        render();
      }, '업로드 중...');
    };
  }

  /* ---------- 성적 상세 ---------- */
  function scoreDetail(id) {
    const t = Store.get('tests', id);
    if (!t) { location.hash = '#scores'; return; }
    const s = Store.scoreOf(t.id, me.id);
    const st = Store.testStats(t.id);
    const has = hasScore(s);
    const diff = has && st.avg !== null ? Math.round((s.score - st.avg) * 10) / 10 : null;
    $view.innerHTML = `
      <section class="card stack">
        <div>
          <p class="muted small">${UI.fmtDate(t.date)} · ${esc(t.className)}</p>
          <h2 style="font-size:19px;font-weight:800;margin-top:4px">${esc(t.title)}</h2>
          ${t.unitIds.length && Store.testUnits(t).length ? `<p class="muted small" style="margin-top:4px">시험 범위 · ${esc(Store.testUnits(t).map((u) => u.title).join(', '))}</p>` : ''}
        </div>
        <div class="score-big">${has ? s.score : '-'}<small> / ${t.maxScore}점</small></div>
        <div class="stat-grid">
          <div><b>${st.avg ?? '-'}</b><span>반 평균</span></div>
          <div><b>${st.max ?? '-'}</b><span>최고점</span></div>
          <div><b>${diff === null ? '-' : (diff > 0 ? '+' : '') + diff}</b><span>평균 대비</span></div>
        </div>
      </section>
      <section class="card">
        <div class="card-title">선생님 피드백</div>
        ${s && s.feedback ? `<div class="feedback-box">${nl2br(s.feedback)}</div>` : '<p class="muted small">아직 피드백이 없어요.</p>'}
      </section>
      ${parent ? weakCard(t) : ''}`;
  }
  // 학부모: 이 시험 범위에서 선생님이 체크한 취약 파트 (지금 상태)
  function weakCard(t) {
    const list = Store.weakInTest(t, me.id);
    if (!t.unitIds.length || !Store.testUnits(t).length) return '';
    const LV = { weak: '취약', improving: '보완 중', resolved: '해결' };
    return `
      <section class="card stack">
        <div class="card-title">취약 파트 <span class="muted small" style="font-weight:500">이 시험 범위 중 선생님이 체크한 부분</span></div>
        ${list.length ? list.map(({ u, w }) => `
          <div class="weak-item">
            <div class="row" style="gap:6px;flex-wrap:wrap"><span class="badge lv-${w.level}">${LV[w.level]}</span><b>${esc(u.title)}</b>${w.points.length ? `<span class="muted small">${esc(w.points.join(', '))}</span>` : ''}</div>
            ${w.note ? `<p class="small" style="margin:4px 0 0">${esc(w.note)}</p>` : ''}
          </div>`).join('') : '<p class="muted small">이 시험 범위에서 따로 약하다고 체크된 부분이 없어요.</p>'}
      </section>`;
  }

  /* ---------- 점수 추이 차트 (SVG) ---------- */
  const chartSVG = (rows) => UI.scoreChart(rows);
  /* ============================================================
   * 질문하기
   *  - 질문노트(akymath.kr/ask)와 같은 서버 함수(ask)를 학생 로그인으로 호출 (횟수 제한 없음)
   *  - '풀이가 필요해요'는 단계별 풀이(style: steps)를 받아, 학생이 한 단계씩 눌러서 열어 봄
   * ============================================================ */
  const ask = { form: { mode: 'solve', problem: null, work: [], note: '' }, pending: null, list: [], listLoaded: false, listLoading: false, previews: {} };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const ASK_VERDICT = { correct: ['정답', 'badge-success'], wrong: ['오답', 'badge-danger'], unclear: ['확인 어려움', 'badge-warn'] };

  // 사진 줄이기 (긴 변 1600px JPEG + 기록용 작은 썸네일)
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 열 수 없어요. 다른 사진으로 해 주세요.')); };
      img.src = url;
    });
  }
  function toJpeg(img, max, q) {
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  }
  async function askAddFiles(kind, files) {
    const f = ask.form;
    try {
      if (kind === 'problem') {
        if (!files[0]) return;
        const img = await loadImage(files[0]);
        const full = toJpeg(img, 1600, 0.86);
        f.problem = { data: full.split(',')[1], preview: full, thumb: toJpeg(img, 240, 0.6) };
      } else {
        const room = 3 - f.work.length;
        if (files.length > room) UI.toast('풀이 사진은 3장까지 올릴 수 있어요.', 'error');
        for (const file of files.slice(0, room)) {
          const img = await loadImage(file);
          // 풀이 사진은 AI가 줄이지 않는 크기(긴 변 1568px, 약 115만 화소 이하)로 보내고 크기를 함께 알려 줌 → 빨간 펜 위치가 정확해짐
          const W = img.naturalWidth, H = img.naturalHeight;
          const s = Math.min(1, 1568 / Math.max(W, H), Math.sqrt(1150000 / (W * H)));
          const full = toJpeg(img, Math.round(Math.max(W, H) * s), 0.88);
          f.work.push({ data: full.split(',')[1], preview: full, thumb: toJpeg(img, 240, 0.6), w: Math.round(W * s), h: Math.round(H * s) });
        }
      }
    } catch (e) { UI.toast(e.message, 'error'); }
    render();
  }

  async function askSubmit() {
    const f = ask.form;
    if (!f.problem) return UI.toast('문제 사진을 올려 주세요.', 'error');
    if (f.mode === 'check' && !f.work.length) return UI.toast('내 풀이 사진을 올려 주세요.', 'error');
    const mode = f.mode;
    const req = { mode, note: f.note.trim(), thumbs: [f.problem.thumb, ...(mode === 'check' ? f.work.map((w) => w.thumb) : [])], startedAt: Date.now(), chars: 0 };
    const workPreviews = mode === 'check' ? f.work.map((w) => w.preview) : [];
    const body = {
      action: 'ask', mode, style: 'steps', marks: mode === 'check', note: req.note, deviceId: 'app-' + me.id,
      problem: { type: 'image/jpeg', data: f.problem.data },
      work: mode === 'check' ? f.work.map((w) => ({ type: 'image/jpeg', data: w.data, w: w.w, h: w.h })) : [],
    };
    ask.pending = req;
    render();

    let text = '', done = null, failed = '';
    try {
      const { data } = await Store.client.auth.getSession();
      const token = data.session && data.session.access_token;
      if (!token) throw new Error('로그인이 풀렸어요. 다시 로그인해 주세요.');
      const cfg = window.APP_CONFIG;
      const res = await fetch(cfg.SUPABASE_URL + '/functions/v1/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, apikey: cfg.SUPABASE_ANON_KEY },
        body: JSON.stringify(body),
      });
      if (!res.ok || !res.body) {
        let b = {};
        try { b = await res.json(); } catch (e) { /* JSON 아님 */ }
        throw new Error(b.error || '서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.');
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buf += dec.decode(value, { stream: true });
        let k;
        while ((k = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, k); buf = buf.slice(k + 2);
          const line = chunk.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const ev = JSON.parse(line.slice(6));
          if (ev.type === 'delta') { text += ev.text; req.chars = text.length; }
          else if (ev.type === 'done') done = ev;
          else if (ev.type === 'error') failed = ev.message;
        }
      }
      if (!done && !failed) failed = '연결이 끊겼어요. 다시 해 주세요.';
    } catch (e) {
      failed = e.message || '풀이 중 문제가 생겼어요.';
    }

    ask.pending = null;
    if (failed && !text) { UI.toast(failed, 'error'); if (location.hash.startsWith('#ask')) render(); return; }
    const id = (done && done.id) || 'local-' + Date.now();
    const verdictLine = UI.stripVerdict(text) !== text ? (text.match(/판정:\s*(정답|오답|확인 어려움)/) || [])[1] : null;
    const item = {
      id, mode, note: req.note, answer: text, created_at: new Date().toISOString(),
      verdict: mode === 'check' ? ((done && done.verdict) || { '정답': 'correct', '오답': 'wrong', '확인 어려움': 'unclear' }[verdictLine] || 'unclear') : null,
    };
    lsSet('ask-thumb-' + id, req.thumbs);
    if (workPreviews.length) ask.previews[id] = workPreviews; // 방금 보낸 풀이 사진 (첨삭 표시용)
    ask.list.unshift(item);
    ask.form = { mode, problem: null, work: [], note: '' };
    if (failed) UI.toast(failed, 'error');
    if (location.hash.startsWith('#ask')) location.hash = '#ask/' + id;
    else UI.toast('질문 탭에 풀이가 도착했어요.');
  }

  function askWaiting() {
    const p = ask.pending;
    $view.innerHTML = `
      <section class="card stack ask-wait">
        <div class="ask-thumbs">${p.thumbs.map((t) => `<div class="ask-thumb"><img src="${t}" alt=""></div>`).join('')}</div>
        <div class="ask-wait-bar"><i></i></div>
        <p style="font-weight:700" id="askWaitMsg">${p.mode === 'check' ? '내 풀이를 한 줄씩 따라가며 보고 있어요' : '문제를 읽고 풀이를 만들고 있어요'}</p>
        <p class="muted small"><b id="askSec">0</b>초 · 보통 1분 안팎 걸려요. 이 화면을 닫지 말아 주세요.</p>
      </section>`;
    clearInterval(ask.tick);
    ask.tick = setInterval(() => {
      const sec = document.getElementById('askSec');
      if (!ask.pending || !sec) { clearInterval(ask.tick); return; }
      sec.textContent = Math.floor((Date.now() - ask.pending.startedAt) / 1000);
      if (ask.pending.chars) document.getElementById('askWaitMsg').textContent = '거의 다 됐어요. 풀이를 정리하고 있어요';
    }, 1000);
  }

  async function loadAskList() {
    ask.listLoading = true;
    const res = await Store.client.from('ask_questions').select('id, mode, verdict, note, answer, created_at, images')
      .eq('student_id', me.id).order('created_at', { ascending: false }).limit(50);
    ask.listLoading = false; ask.listLoaded = true;
    if (res.error) { console.warn(res.error); }
    else {
      const local = ask.list.filter((x) => String(x.id).startsWith('local-'));
      ask.list = [...local, ...res.data];
    }
    if (location.hash === '#ask' || location.hash === '') render();
  }

  function askBadges(r) {
    const v = r.mode === 'check' && ASK_VERDICT[r.verdict];
    return `<span class="badge ${r.mode === 'check' ? 'badge-warn' : 'badge-primary'}">${r.mode === 'check' ? '첨삭' : '풀이'}</span>`
      + (v ? ` <span class="badge ${v[1]}">${v[0]}</span>` : '');
  }
  function askItem(r) {
    const t = lsGet('ask-thumb-' + r.id, null);
    const cards = r.mode === 'check' ? 0 : buildSteps(r.answer).length;
    const opened = Math.min(lsGet('ask-open-' + r.id, 1), cards);
    return `
      <a class="list-item" href="#ask/${r.id}">
        ${t && t[0] ? `<div class="ask-li-thumb"><img src="${t[0]}" alt=""></div>` : `<div class="icon-box">${r.mode === 'check' ? '✏️' : '📷'}</div>`}
        <div class="grow">
          <div class="title ellipsis">${esc(r.note || UI.answerPreview(r.answer) || '질문')}</div>
          <div class="sub">${askBadges(r)} ${UI.fmtDateTime(r.created_at)}${cards ? ` · ${opened}/${cards} 열람` : ''}</div>
        </div>
        <span class="chev">›</span>
      </a>`;
  }

  // 풀이 글을 카드로 나누기: ## 제목별, '풀이'는 ### 단계별 (없으면 번호 목록으로)
  function splitSteps(body) {
    const out = []; let cur = null;
    body.split('\n').forEach((line) => {
      const h3 = line.match(/^###\s+(.*)$/);
      if (h3) { cur = { title: h3[1].replace(/^\d+\s*단계\s*[:：.)]?\s*/, '').trim(), lines: [] }; out.push(cur); }
      else { if (!cur) { cur = { title: '', lines: [] }; out.push(cur); } cur.lines.push(line); }
    });
    let steps = out.map((s) => ({ title: s.title, body: s.lines.join('\n').trim() })).filter((s) => s.title || s.body);
    if (steps.length <= 1) {
      const parts = body.split(/\n(?=\d+[.)]\s)/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1) steps = parts.map((p) => ({ title: '', body: p.replace(/^\d+[.)]\s+/, '') }));
    }
    return steps.length ? steps : [{ title: '', body }];
  }
  function buildSteps(md) {
    const sections = []; let cur = null;
    UI.stripVerdict(md).split('\n').forEach((line) => {
      const h2 = line.match(/^##\s+([^#].*)$/);
      if (h2) { cur = { title: h2[1].trim(), lines: [] }; sections.push(cur); }
      else { if (!cur) { cur = { title: '', lines: [] }; sections.push(cur); } cur.lines.push(line); }
    });
    const cards = [];
    for (const s of sections) {
      const body = s.lines.join('\n').trim();
      if (!body) continue;
      if (/^풀이/.test(s.title)) splitSteps(body).forEach((st, i) => cards.push({ kind: 'step', label: `${i + 1}단계`, title: st.title, body: st.body }));
      else if (/^답/.test(s.title)) cards.push({ kind: 'answer', label: '답', title: '', body });
      else if (/핵심/.test(s.title)) cards.push({ kind: 'hint', label: '핵심 원리', title: '', body });
      else cards.push({ kind: /문제 읽기/.test(s.title) ? 'read' : 'extra', label: s.title || '풀이', title: '', body });
    }
    return cards;
  }

  // 첨삭: 학생 풀이 사진 위에 빨간 펜 표시 (답변 끝 ```marks 블록). 방금 보낸 사진은 메모리에서, 아니면 저장소에서
  function askMarksSection(r) {
    const marks = UI.askMarks(r.answer);
    if (!marks.length) return '';
    const local = ask.previews[r.id] || [];
    const stored = (Array.isArray(r.images) ? r.images : []).filter((im) => im.kind === 'work');
    const figs = [...new Set(marks.map((m) => m.img))].sort((a, b) => a - b).map((n) => {
      const own = marks.filter((m) => m.img === n);
      if (local[n - 1]) return UI.markFigure(`src="${local[n - 1]}"`, own);
      if (stored[n - 1]) return UI.markFigure(`data-file-id="${esc(stored[n - 1].path)}"`, own);
      return '';
    }).join('');
    if (!figs) return '';
    return `
      <section class="card stack" id="askMarks">
        <div class="row between"><b>✏️ 내 풀이에 표시했어요</b><button type="button" class="link-btn" id="markToggle">표시 끄기</button></div>
        ${figs}
        <p class="muted small">AI가 표시한 위치라 조금 어긋날 수 있어요. 자세한 설명은 아래를 보세요.</p>
      </section>`;
  }

  async function askDetail(id) {
    let r = ask.list.find((x) => String(x.id) === id);
    if (!r) {
      $view.innerHTML = '<div class="empty">불러오는 중...</div>';
      const res = await Store.client.from('ask_questions').select('id, mode, verdict, note, answer, created_at, images').eq('id', id).maybeSingle();
      if (res.error || !res.data) { $view.innerHTML = '<div class="empty">질문을 찾을 수 없어요</div>'; return; }
      r = res.data;
      ask.list.push(r);
      if (location.hash !== '#ask/' + id) return;
    }
    $title.textContent = r.mode === 'check' ? '내 풀이 첨삭' : '단계별 풀이';
    const thumbs = lsGet('ask-thumb-' + r.id, []);
    const head = `
      <section class="card ask-head">
        ${thumbs.length ? `<div class="ask-thumbs">${thumbs.map((t) => `<div class="ask-thumb"><img src="${t}" alt=""></div>`).join('')}</div>` : ''}
        <div class="row wrap" style="gap:6px">${askBadges(r)}<span class="muted small">${UI.fmtDateTime(r.created_at)}</span></div>
        ${r.note ? `<p class="small">💬 ${esc(r.note)}</p>` : ''}
      </section>`;

    if (r.mode === 'check') {
      $view.innerHTML = `${head}${askMarksSection(r)}<section class="card ask-md ${esc(r.verdict || '')}">${UI.renderMd(UI.stripVerdict(r.answer))}</section>`;
      const sec = document.getElementById('askMarks');
      if (sec) {
        const toggle = document.getElementById('markToggle');
        const apply = () => {
          const off = lsGet('ask-marks-off', false);
          sec.classList.toggle('marks-off', off);
          toggle.textContent = off ? '표시 켜기' : '표시 끄기';
        };
        toggle.onclick = () => { lsSet('ask-marks-off', !lsGet('ask-marks-off', false)); apply(); };
        apply();
        // 저장소에서 불러오는 사진: 못 불러오면(권한 등) 이 칸을 숨김
        sec.querySelectorAll('img[data-file-id]').forEach((img) => img.onerror = () => sec.remove());
        UI.hydrateImages(sec).then(() => {
          if ([...sec.querySelectorAll('img[data-file-id]')].some((img) => !img.getAttribute('src'))) sec.remove();
        }, () => sec.remove());
      }
      return;
    }

    const cards = buildSteps(r.answer);
    const key = 'ask-open-' + r.id;
    const opened = Math.max(1, Math.min(lsGet(key, 1), cards.length));
    const html = cards.map((c, i) => {
      const icon = { read: '📖', hint: '💡', step: '✍️', answer: '✅', extra: '🔁' }[c.kind];
      if (i < opened) return `
        <section class="step-card open ${c.kind}" id="step-${i}">
          <div class="step-head"><span class="step-tag">${icon} ${esc(c.label)}</span>${c.title ? `<b>${esc(c.title)}</b>` : ''}</div>
          <div class="ask-md">${UI.renderMd(c.body)}</div>
        </section>`;
      if (i === opened) return `
        <button type="button" class="step-card next ${c.kind}" id="openNext">
          <span class="step-tag">${icon} ${esc(c.label)}</span>
          <span class="step-next-text">${c.kind === 'answer' ? '끝까지 고민해 봤나요? 눌러서 답 확인하기'
            : c.kind === 'step' && c.title ? `${esc(c.title)} · 눌러서 보기` : '눌러서 보기'}</span>
        </button>`;
      return `<div class="step-card locked"><span class="step-tag">🔒 ${esc(c.label)}</span></div>`;
    }).join('');

    $view.innerHTML = `${head}
      <div class="step-progress"><span>${opened} / ${cards.length} 열람</span><i style="width:${Math.round(opened / cards.length * 100)}%"></i></div>
      <p class="muted small" style="margin:0 4px">한 단계씩 열어 보고, 다음 단계는 먼저 스스로 해 보세요.</p>
      <div class="steps">${html}</div>
      <div class="row between" style="padding:0 4px">
        ${opened > 1 ? '<button type="button" class="link-btn" id="hideAll">처음부터 다시 가리기</button>' : '<span></span>'}
        ${opened < cards.length ? '<button type="button" class="link-btn" id="showAll">남은 풀이 모두 보기</button>' : ''}
      </div>`;

    const go = (n, scrollTo) => {
      lsSet(key, n);
      render();
      if (scrollTo !== undefined) document.getElementById('step-' + scrollTo)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const next = document.getElementById('openNext');
    if (next) next.onclick = () => go(opened + 1, opened);
    const all = document.getElementById('showAll');
    if (all) all.onclick = () => go(cards.length);
    const hide = document.getElementById('hideAll');
    if (hide) hide.onclick = () => go(1);
  }

  /* ============================================================
   * 학부모 화면 (읽기 전용: 자녀 숙제 제출 여부, 성적, 선생님 리포트)
   *  - me = 지금 보고 있는 자녀 → 성적 화면은 학생 화면을 그대로 씀
   * ============================================================ */
  const myReports = () => Store.where('report_logs', (r) => r.studentId === me.id && r.channel === 'app')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // 주간: 11월 3주차 주간 리포트 (그 주 목요일이 속한 달 기준) · 월간: 11월 월간 리포트
  const weekLabelOf = (from) => {
    const d = new Date(from + 'T00:00:00'); d.setDate(d.getDate() + 3);
    return `${d.getMonth() + 1}월 ${Math.ceil(d.getDate() / 7)}주차`;
  };
  const reportTitle = (r) => {
    if (r.kind === 'weekly' && r.periodStart) return `${weekLabelOf(r.periodStart)} 주간 리포트`;
    if (r.kind === 'monthly' && r.periodStart) return `${Number(r.periodStart.slice(5, 7))}월 월간 리포트`;
    return r.periodStart && r.periodEnd ? `${UI.fmtDate(r.periodStart)} ~ ${UI.fmtDate(r.periodEnd)} 리포트` : '학습 리포트';
  };

  function parentHwStatus(a) {
    const s = mySub(a.id);
    if (!s) return UI.isOverdue(a.dueDate)
      ? '<span class="badge badge-danger">미제출</span>'
      : `<span class="badge badge-warn">진행 중 ${UI.dday(a.dueDate)}</span>`;
    if (UI.inClass(s)) return '<span class="badge badge-success">수업 확인</span>';
    const late = UI.isLate(a.dueDate, s.submittedAt) ? ' <span class="badge badge-warn">지각</span>' : '';
    return (s.status === 'checked' ? '<span class="badge badge-success">확인완료</span>' : '<span class="badge badge-primary">제출완료</span>') + late;
  }
  const reportItem = (r) => `
    <a class="list-item" href="#reports/${r.id}">
      <div class="icon-box">📨</div>
      <div class="grow">
        <div class="title ellipsis">${esc(reportTitle(r))} ${r.readAt ? '' : '<span class="badge badge-new">N</span>'}</div>
        <div class="sub">${UI.fmtDateTime(r.createdAt)} 받음</div>
      </div>
      <span class="chev">›</span>
    </a>`;
  const parentHwItem = (a) => `
    <a class="list-item" href="#homework/${a.id}">
      <div class="grow"><div class="title ellipsis">${esc(a.title)}</div><div class="sub">마감 ${UI.fmtDate(a.dueDate)}</div></div>
      <span class="row" style="gap:4px;flex-shrink:0">${parentHwStatus(a)}</span>
    </a>`;

  const parentRoutes = {
    home() {
      const kids = Store.childrenOf(parent.id);
      const hw = myAssignments();
      const past = hw.filter((a) => UI.isOverdue(a.dueDate));
      const pastDone = past.filter((a) => mySub(a.id)).length;
      const missed = past.length - pastDone;
      const recent = hw.slice().reverse().slice(0, 4);
      const reports = myReports();
      const scored = myTests().map((t) => ({ t, s: Store.scoreOf(t.id, me.id), st: Store.testStats(t.id) })).filter((x) => hasScore(x.s));
      const latest = scored[scored.length - 1];

      $view.innerHTML = `
        ${kids.length > 1 ? `<div class="chips">${kids.map((k) => `<button type="button" class="chip ${k.id === me.id ? 'active' : ''}" data-child="${k.id}">${esc(k.name)}</button>`).join('')}</div>` : ''}
        <section class="card hello">
          <h2>${esc(me.name)} 학생 학습 현황</h2>
          <p>${esc(me.school)}${me.school ? ' · ' : ''}${esc(Store.classLabel(me))}</p>
          <div class="stats">
            <a href="#homework"><b>${past.length ? `${pastDone}/${past.length}` : '-'}</b><span>숙제 제출</span></a>
            <a href="#homework"><b>${missed}</b><span>미제출</span></a>
            <a href="#scores"><b>${latest ? latest.s.score : '-'}</b><span>최근 점수</span></a>
          </div>
        </section>

        <section>
          <div class="section-label row between"><span>📨 선생님 리포트</span><a href="#reports" class="small">전체보기</a></div>
          <div class="list">${reports.length ? reports.slice(0, 2).map(reportItem).join('') : '<div class="empty">아직 받은 리포트가 없어요</div>'}</div>
        </section>

        <section>
          <div class="section-label row between"><span>📝 최근 숙제</span><a href="#homework" class="small">전체보기</a></div>
          <div class="list">${recent.length ? recent.map(parentHwItem).join('') : '<div class="empty">숙제가 없어요</div>'}</div>
        </section>

        ${latest ? `
        <section>
          <div class="section-label row between"><span>📊 최근 테스트</span><a href="#scores" class="small">전체보기</a></div>
          <a class="card row" href="#scores/${latest.t.id}">
            <div class="grow"><div style="font-weight:700">${esc(latest.t.title)}</div><div class="muted small">${UI.fmtDate(latest.t.date)}${latest.st.avg !== null ? ` · 반 평균 ${latest.st.avg}` : ''}</div></div>
            <div class="score-pill">${latest.s.score}<span class="muted small"> / ${latest.t.maxScore}</span></div>
          </a>
        </section>` : ''}`;
      $view.querySelectorAll('[data-child]').forEach((b) => b.onclick = () => { lsSet('parent-child', b.dataset.child); render(); });
    },

    reports(id) {
      if (id) {
        const r = Store.get('report_logs', id);
        // 카톡 링크로 다른 자녀(형제·자매)의 리포트를 열면 그 자녀로 바꿔서 보여줌
        if (r && r.studentId !== me.id && Store.childrenOf(parent.id).some((k) => k.id === r.studentId)) {
          lsSet('parent-child', r.studentId); render(); return;
        }
        if (!r || r.studentId !== me.id) { location.hash = '#reports'; return; }
        $view.innerHTML = `
          <article class="card stack">
            <div class="detail-head">
              <p class="muted small">${esc(me.name)} · ${UI.fmtDateTime(r.createdAt)} 받음</p>
              <h2 style="margin-top:4px">${esc(reportTitle(r))}</h2>
            </div>
            <hr style="border:0;border-top:1px solid var(--line);margin:4px 0">
            <div class="detail-body report-body">${nl2br(r.content)}</div>
          </article>`;
        Store.markReportRead(r.id).then(() => {
          document.getElementById('repDot')?.classList.toggle('hidden', !myReports().some((x) => !x.readAt));
        });
        return;
      }
      const list = myReports();
      $view.innerHTML = `<div class="list">${list.length ? list.map(reportItem).join('') : '<div class="empty">아직 받은 리포트가 없어요</div>'}</div>`;
    },

    homework(id) {
      if (id) {
        const a = Store.get('assignments', id);
        if (!a) { location.hash = '#homework'; return; }
        const s = mySub(a.id);
        $view.innerHTML = `
          <section class="card stack">
            <div class="detail-head">
              <div class="row wrap">${parentHwStatus(a)}<span class="muted small">마감 ${UI.fmtDate(a.dueDate)}</span></div>
              <h2 style="margin-top:8px">${esc(a.title)}</h2>
            </div>
            ${a.description ? `<div class="detail-body">${nl2br(a.description)}</div>` : ''}
          </section>
          <section class="card stack">
            <div class="card-title">제출 현황</div>
            ${s && UI.inClass(s) ? `
              <p>📋 수업 시간에 선생님이 숙제를 확인했어요.</p>
              ${s.feedback ? `<div class="feedback-box"><strong>선생님 피드백</strong>${nl2br(s.feedback)}</div>` : ''}`
            : s ? `
              <p>${UI.fmtDateTime(s.submittedAt)} 제출 · 파일 ${s.files?.length || 0}개</p>
              ${s.feedback ? `<div class="feedback-box"><strong>선생님 피드백</strong>${nl2br(s.feedback)}</div>` : ''}
              ${s.status === 'checked' && !s.feedback ? '<div class="feedback-box"><strong>선생님 확인 완료</strong>확인했어요 👍</div>' : ''}
              ${s.status !== 'checked' ? '<p class="muted small">선생님이 확인하기 전이에요.</p>' : ''}`
            : `<p class="muted">${UI.isOverdue(a.dueDate) ? '마감일까지 제출하지 않았어요.' : '아직 제출하지 않았어요.'}</p>`}
          </section>`;
        return;
      }
      const all = myAssignments();
      const open = all.filter((a) => !UI.isOverdue(a.dueDate));
      const past = all.filter((a) => UI.isOverdue(a.dueDate)).reverse();
      $view.innerHTML = `
        <div class="section-label">진행 중인 숙제 ${open.length}</div>
        <div class="list">${open.length ? open.map(parentHwItem).join('') : '<div class="empty">진행 중인 숙제가 없어요</div>'}</div>
        <div class="section-label">지난 숙제 ${past.length}</div>
        <div class="list">${past.length ? past.map(parentHwItem).join('') : '<div class="empty">지난 숙제가 없어요</div>'}</div>`;
    },

    scores(id) { return routes.scores(id); },
  };

  /* ---------- 시작 ---------- */
  $back.onclick = () => history.back();
  document.getElementById('logoutBtn').onclick = async () => { await Store.signOut(); location.hash = ''; render(); };
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  UI.bindDownloads(document);
  // 선생님이 공지·성적·피드백을 올리면 자동 반영 (입력 중일 때는 건너뜀)
  Store.onChange(() => {
    const ae = document.activeElement;
    if (ae && ae !== document.body && $view.contains(ae)) return;
    if (document.querySelector('#picked .file-chip')) return; // 파일 고르는 중
    if ($view.querySelector('.clip-panel')) return; // 풀이영상 보는 중
    render();
  });

  (async function boot() {
    if (!Store.client) { document.body.classList.add('logged-out'); $view.innerHTML = UI.setupNotice(); return; }
    document.body.classList.add('logged-out');
    $view.innerHTML = '<div class="empty" style="padding-top:40vh">불러오는 중...</div>';
    try { await Store.init(); }
    catch (e) { console.error(e); UI.toast(UI.errMsg(e), 'error'); }
    render();
  })();
})();

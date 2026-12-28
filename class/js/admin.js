/* 관리자 웹 */
(function () {
  'use strict';
  const $view = document.getElementById('view');
  const $title = document.getElementById('pageTitle');
  const { esc, nl2br } = UI;

  const TITLES = { dashboard: '대시보드', homework: '숙제 관리', materials: '자료실', videos: '부교재 풀이영상', notices: '공지사항', scores: '성적 관리', students: '학생 관리', reports: '학부모 리포트', weak: '취약 체크', ask: '질문노트' };
  const byNewest = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '');
  const studentName = (id) => Store.get('students', id)?.name || '(삭제된 학생)';
  const hasScore = (s) => s && s.score !== null && s.score !== undefined;
  const classOptions = (selected = '', withAll = true) =>
    (withAll ? ['전체', ...Store.classes()] : Store.classes())
      .map((c) => `<option ${c === selected ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const classBadges = (s) => s.classNames.map((c) => `<span class="badge">${esc(c)}</span>`).join(' ');
  // 학생 반 고르기: 기존 반은 체크, 새 반은 입력 (쉼표로 여러 개)
  const classPicker = (selected = []) => {
    const all = Store.classes();
    return `
      <div class="field span-4"><span>반 (여러 개 고를 수 있어요)</span>
        ${all.length ? `<div class="row wrap" style="gap:6px 16px;margin-bottom:6px">${all.map((c) => `
          <label class="check"><input type="checkbox" name="cls" value="${esc(c)}" ${selected.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>` : ''}
        <input type="text" name="newClasses" placeholder="${all.length ? '새 반 추가 (선택) · 예) 고2 B반, 고2 심화반' : '예) 고1 A반 (여러 반이면 쉼표로 구분)'}">
      </div>`;
  };
  const readClasses = (f) => {
    const list = [...f.querySelectorAll('[name=cls]:checked')].map((x) => x.value)
      .concat(f.newClasses.value.split(',').map((x) => x.trim()).filter(Boolean));
    const out = [...new Set(list)];
    if (!out.length) throw new Error('반을 하나 이상 골라 주세요.');
    if (out.includes('전체')) throw new Error("'전체'는 반 이름으로 쓸 수 없어요.");
    return out;
  };
  const noClassHint = () => (Store.classes().length ? '' : '<p class="muted small">먼저 <a href="#students" style="color:var(--primary)">학생 관리</a>에서 학생을 등록하면 반 목록이 생겨요.</p>');

  // 폼 제출 공통: 버튼 잠금 + 오류 토스트 + 완료 후 다시 그리기
  const onSubmit = (form, fn, label) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      UI.busy(e.submitter, async () => { await fn(form); render(); }, label);
    };
  };
  const onClick = (selector, fn) => $view.querySelectorAll(selector).forEach((b) => {
    b.onclick = () => UI.busy(b, async () => { if ((await fn(b)) !== false) render(); });
  });

  /* ---------- 라우팅 ---------- */
  function render() {
    if (!Store.user() || !Store.isAdmin()) return renderLogin();
    document.getElementById('loginRoot')?.remove();
    document.querySelector('.layout').classList.remove('hidden');
    document.getElementById('academyName').textContent = Store.settings().academyName;

    const [route = 'dashboard', param] = location.hash.slice(1).split('/');
    const view = routes[route] ? route : 'dashboard';
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
    $title.textContent = TITLES[view];

    const pending = Store.where('submissions', (s) => s.status === 'submitted').length;
    const pc = document.getElementById('pendingCount');
    pc.textContent = pending; pc.classList.toggle('hidden', !pending);

    routes[view](param && decodeURIComponent(param));
    UI.hydrateImages($view);
  }

  function renderLogin() {
    document.querySelector('.layout').classList.add('hidden');
    if (document.getElementById('loginRoot')) return;
    const root = document.createElement('div');
    root.id = 'loginRoot';
    root.className = 'admin-login';
    root.innerHTML = `
      <form class="card stack">
        <div><div style="font-size:36px">📘</div><h2>${esc(Store.settings().academyName)}</h2><p class="muted small">관리자 로그인</p></div>
        <label class="field"><span>이메일</span><input type="text" name="email" autocomplete="username" required></label>
        <label class="field"><span>비밀번호</span><input type="password" name="pw" autocomplete="current-password" required></label>
        <button class="btn btn-primary btn-block">로그인</button>
      </form>`;
    document.body.appendChild(root);
    root.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      UI.busy(e.submitter, async () => {
        await Store.signIn(f.email.value, f.pw.value);
        if (!Store.isAdmin()) {
          await Store.signOut();
          throw new Error('관리자 권한이 없는 계정이에요. (supabase/make-admin.sql 참고)');
        }
        render();
      }, '로그인 중...');
    };
  }

  /* ============================================================
   * 화면들
   * ============================================================ */
  const routes = {
    /* ---------- 대시보드 ---------- */
    dashboard() {
      const subs = Store.all('submissions').slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      const pending = subs.filter((s) => s.status === 'submitted');
      const active = Store.where('assignments', (a) => !UI.isOverdue(a.dueDate));
      $view.innerHTML = `
        ${Store.all('students').length ? '' : `
        <section class="card" style="border-color:var(--primary)">
          <div class="card-title">👋 시작하기</div>
          <p>1) <a href="#students" style="color:var(--primary);font-weight:700">학생 관리</a>에서 학생 계정을 만들고 →
             2) 학생에게 아이디·비밀번호를 알려주면 → 3) 학생 앱에서 로그인할 수 있어요.</p>
        </section>`}
        <div class="stats">
          <a class="card stat" href="#students"><div class="label">전체 학생</div><div class="value">${Store.all('students').length}</div></a>
          <a class="card stat" href="#homework"><div class="label">확인 대기 숙제</div><div class="value ${pending.length ? 'alert' : ''}">${pending.length}</div></a>
          <a class="card stat" href="#homework"><div class="label">진행 중 숙제</div><div class="value">${active.length}</div></a>
          <a class="card stat" href="#materials"><div class="label">자료실 자료</div><div class="value">${Store.all('materials').length}</div></a>
        </div>
        <div class="two-col">
          <section>
            <div class="card-title">최근 숙제 제출</div>
            <div class="table-wrap"><table>
              <thead><tr><th>학생</th><th>숙제</th><th>제출 시각</th><th>상태</th></tr></thead>
              <tbody>${subs.slice(0, 8).map((s) => {
                const a = Store.get('assignments', s.assignmentId);
                return `<tr>
                  <td><b>${esc(studentName(s.studentId))}</b></td>
                  <td><a class="title-link" href="#homework/${s.assignmentId}">${esc(a?.title || '-')}</a></td>
                  <td class="muted">${UI.fmtDateTime(s.submittedAt)}</td>
                  <td>${statusBadge(s, a)}</td></tr>`;
              }).join('') || '<tr><td colspan="4" class="empty">제출된 숙제가 없습니다</td></tr>'}</tbody>
            </table></div>
          </section>
          <section>
            <div class="card-title">최근 공지 <a href="#notices" class="btn btn-sm">공지 작성</a></div>
            <div class="table-wrap"><table><tbody>
              ${Store.all('notices').slice().sort(byNewest).slice(0, 5).map((n) => `
                <tr><td>${n.pinned ? '📌 ' : ''}<b>${esc(n.title)}</b><div class="muted small">${esc(n.className)} · ${UI.fmtDate(n.createdAt)}</div></td></tr>`).join('')
                || '<tr><td class="empty">공지가 없습니다</td></tr>'}
            </tbody></table></div>
          </section>
        </div>`;
    },

    /* ---------- 숙제 관리 ---------- */
    homework(id) {
      if (id) return homeworkDetail(id);
      const liveClasses = Store.classes();
      const allHw = Store.all('assignments').slice().sort((a, b) => b.dueDate.localeCompare(a.dueDate));
      // 학생이 없어 사라진 반도 숙제가 남아 있으면 필터에 보여 줌 (성적 관리와 같은 방식)
      const goneClasses = [...new Set(allHw.map((a) => a.className))]
        .filter((c) => c && c !== '전체' && !liveClasses.includes(c)).sort((a, b) => a.localeCompare(b));
      if (hwClass !== 'all' && !liveClasses.includes(hwClass) && !goneClasses.includes(hwClass)) hwClass = 'all';
      const isGone = goneClasses.includes(hwClass);
      // 반을 고르면 그 반 숙제 + '전체' 대상 숙제 (학생 없는 반은 그 반 숙제만)
      const list = hwClass === 'all' ? allHw
        : allHw.filter((a) => (isGone ? a.className === hwClass : Store.targets(a, hwClass)));
      const chip = (k, label) => `<button class="chip ${hwClass === k ? 'active' : ''}" data-hclass="${esc(k)}">${esc(label)}</button>`;
      $view.innerHTML = `
        <details class="card form-card" ${allHw.length ? '' : 'open'}>
          <summary>＋ 새 숙제 등록</summary>
          <form id="hwForm" class="stack">
            ${noClassHint()}
            <div class="form-grid">
              <label class="field span-2"><span>숙제 제목</span><input type="text" name="title" required placeholder="예) 워크북 p.20~25"></label>
              <label class="field"><span>대상 반</span><select name="className">${classOptions()}</select></label>
              <label class="field"><span>마감일</span><input type="date" name="dueDate" required value="${UI.todayStr()}"></label>
              <label class="field span-4"><span>설명</span><textarea name="description" rows="3" placeholder="학생에게 보여줄 안내 사항"></textarea></label>
            </div>
            <div class="form-actions"><button class="btn btn-primary">등록하기</button></div>
          </form>
        </details>
        ${liveClasses.length > 1 || goneClasses.length ? `<div class="filter-bar">${chip('all', '모든 반')}${liveClasses.map((c) => chip(c, c)).join('')}${goneClasses.map((c) => chip(c, `${c} (학생 없음)`)).join('')}</div>` : ''}
        <div class="table-wrap"><table>
          <thead><tr><th>숙제</th><th>대상</th><th>마감</th><th>제출</th><th>확인 대기</th><th></th></tr></thead>
          <tbody>${list.map((a) => {
            // 반을 골랐을 때 '전체' 숙제는 그 반 학생만 셈
            const classOnly = hwClass !== 'all' && a.className === '전체';
            const targets = Store.studentsFor(classOnly ? hwClass : a.className);
            const ids = new Set(targets.map((s) => s.id));
            const subs = Store.where('submissions', (s) => s.assignmentId === a.id && (!classOnly || ids.has(s.studentId)));
            const pending = subs.filter((s) => s.status === 'submitted').length;
            const pct = targets.length ? Math.round((subs.length / targets.length) * 100) : 0;
            return `<tr>
              <td><a class="title-link" href="#homework/${a.id}">${esc(a.title)}</a></td>
              <td><span class="badge">${esc(a.className)}</span></td>
              <td>${UI.fmtDate(a.dueDate)} ${UI.isOverdue(a.dueDate) ? '<span class="badge">마감</span>' : `<span class="badge badge-warn">${UI.dday(a.dueDate)}</span>`}</td>
              <td>${subs.length} / ${targets.length}${classOnly ? ' <span class="muted small">이 반만</span>' : ''}<div class="progress"><i style="width:${pct}%"></i></div></td>
              <td>${pending ? `<span class="badge badge-danger">${pending}건</span>` : '<span class="muted">-</span>'}</td>
              <td class="actions"><a class="btn btn-sm" href="#homework/${a.id}">제출물 보기</a><button class="btn btn-sm btn-danger" data-del-hw="${a.id}">삭제</button></td>
            </tr>`;
          }).join('') || `<tr><td colspan="6" class="empty">${hwClass === 'all' ? '등록된 숙제가 없습니다' : '이 반에 등록된 숙제가 없습니다'}</td></tr>`}</tbody>
        </table></div>`;

      $view.querySelectorAll('[data-hclass]').forEach((b) => b.onclick = () => { hwClass = b.dataset.hclass; render(); });
      const hwForm = document.getElementById('hwForm');
      if (hwClass !== 'all' && !isGone) hwForm.className.value = hwClass;
      onSubmit(hwForm, async (f) => {
        const target = f.className.value;
        await Store.insert('assignments', { title: f.title.value.trim(), className: f.className.value, dueDate: f.dueDate.value, description: f.description.value.trim() });
        if (hwClass !== 'all' && target !== '전체') hwClass = target; // 방금 등록한 숙제가 목록에 보이게
        UI.toast('숙제를 등록했습니다.');
      }, '등록 중...');
      onClick('[data-del-hw]', async (b) => {
        const aid = b.dataset.delHw;
        const forAll = hwClass !== 'all' && Store.get('assignments', aid)?.className === '전체';
        if (!confirm(`${forAll ? '모든 반에 낸 숙제예요. 다른 반에서도 함께 사라집니다.\n' : ''}이 숙제와 학생 제출물(파일 포함)을 모두 삭제할까요?`)) return false;
        const paths = Store.where('submissions', (x) => x.assignmentId === aid).flatMap((s) => (s.files || []).map((f) => f.fileId));
        await Store.remove('assignments', aid); // 제출물은 DB에서 자동 삭제
        await FileDB.remove(paths);
        UI.toast('삭제했습니다.');
      });
    },

    /* ---------- 자료실 ---------- */
    materials() {
      const list = Store.all('materials').slice().sort(byNewest);
      const cats = [...new Set(['수업자료', '기출문제', '해설', ...list.map((m) => m.category)])];
      $view.innerHTML = `
        <details class="card form-card" open>
          <summary>＋ 자료 업로드</summary>
          <form id="matForm" class="stack">
            <div class="form-grid">
              <label class="field span-2"><span>자료 제목</span><input type="text" name="title" required placeholder="예) 2단원 개념 정리"></label>
              <label class="field"><span>분류</span><input type="text" name="category" list="catList" value="수업자료" required><datalist id="catList">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
              <label class="field"><span>공개 대상</span><select name="className">${classOptions()}</select></label>
              <label class="field span-2"><span>파일 (최대 50MB)</span><input type="file" name="file" required></label>
              <label class="field span-2"><span>설명 (선택)</span><input type="text" name="description" placeholder="학생에게 보여줄 한 줄 설명"></label>
            </div>
            <div class="form-actions"><button class="btn btn-primary">업로드</button></div>
          </form>
        </details>
        <div class="table-wrap"><table>
          <thead><tr><th>자료</th><th>분류</th><th>대상</th><th>파일</th><th>등록일</th><th></th></tr></thead>
          <tbody>${list.map((m) => `<tr>
            <td><b>${esc(m.title)}</b>${m.description ? `<div class="muted small">${esc(m.description)}</div>` : ''}</td>
            <td><span class="badge badge-primary">${esc(m.category)}</span></td>
            <td><span class="badge">${esc(m.className)}</span></td>
            <td class="small">${UI.fileIcon(m.fileType, m.fileName)} ${esc(m.fileName)} <span class="muted">${UI.fmtSize(m.fileSize)}</span></td>
            <td class="muted">${UI.fmtDate(m.createdAt)}</td>
            <td class="actions"><button class="btn btn-sm" data-download="${esc(m.fileId)}" data-name="${esc(m.fileName)}">다운로드</button><button class="btn btn-sm btn-danger" data-del-mat="${m.id}">삭제</button></td>
          </tr>`).join('') || '<tr><td colspan="6" class="empty">자료가 없습니다</td></tr>'}</tbody>
        </table></div>`;

      onSubmit(document.getElementById('matForm'), async (f) => {
        const file = f.file.files[0];
        if (file.size > 50 * 1024 * 1024) throw new Error('파일이 너무 커요. (최대 50MB)');
        const fileId = await FileDB.put(file, 'materials');
        await Store.insert('materials', {
          title: f.title.value.trim(), category: f.category.value.trim(), className: f.className.value,
          description: f.description.value.trim(), fileId, fileName: file.name, fileSize: file.size, fileType: file.type,
        });
        UI.toast('자료를 업로드했습니다.');
      }, '업로드 중...');
      onClick('[data-del-mat]', async (b) => {
        if (!confirm('이 자료를 삭제할까요?')) return false;
        const m = Store.get('materials', b.dataset.delMat);
        await Store.remove('materials', m.id);
        await FileDB.remove(m.fileId);
        UI.toast('삭제했습니다.');
      });
    },

    /* ---------- 부교재 풀이영상 (supabase/solution-videos.sql) ---------- */
    // 수업 영상 하나를 유튜브(일부 공개)에 올리고, 번호별 시작 시간만 적으면 학생 앱에 번호 버튼이 생김
    // #videos/draft=... : PC 도우미(video-tool)가 번호를 찾아 보낸 초안 → 새 등록 폼에 채워 두고, 확인 뒤 [등록하기]를 눌러야 저장됨
    videos(editId) {
      const draft = readVidDraft(editId);
      if (editId?.startsWith('draft=')) editId = '';
      const editing = editId ? Store.get('solution_videos', editId) : null;
      vidBusy = !!draft;
      const all = Store.all('solution_videos');
      const liveClasses = Store.classes();
      const goneClasses = [...new Set(all.map((v) => v.className))].filter((c) => !liveClasses.includes(c)).sort();
      if (vidClass !== 'all' && !liveClasses.includes(vidClass) && !goneClasses.includes(vidClass)) vidClass = 'all';
      const list = all.filter((v) => vidClass === 'all' || v.className === vidClass)
        .sort((a, b) => a.className.localeCompare(b.className) || a.book.localeCompare(b.book)
          || a.chapter.localeCompare(b.chapter, 'ko', { numeric: true }));
      const books = [...new Set(all.map((v) => v.book))];
      const chip = (k, label) => `<button class="chip ${vidClass === k ? 'active' : ''}" data-vclass="${esc(k)}">${esc(label)}</button>`;
      const pickCls = editing ? [editing.className] : (vidClass !== 'all' ? [vidClass] : []);
      const clsChoices = [...new Set([...liveClasses, ...pickCls])];
      $view.innerHTML = `
        <details class="card form-card" ${editing || draft || !all.length ? 'open' : ''}>
          <summary>${editing ? '✏️ 풀이영상 수정' : '＋ 풀이영상 등록'}</summary>
          <form id="vidForm" class="stack">
            ${draft ? `<p>🤖 <b>${esc(draft.name)}</b> 에서 번호를 자동으로 찾았어요. 아래 번호 칩을 눌러 시간이 맞는지 확인하고, 반과 교재를 채워 등록해 주세요.</p>` : ''}
            ${noClassHint()}
            <div class="form-grid">
              <div class="field span-4"><span>반 ${editing ? '' : '(여러 반을 고르면 반마다 따로 만들어져요)'} — 그 반 학생에게만 보여요</span>
                <div class="row wrap" style="gap:6px 16px">${clsChoices.map((c) => `
                  <label class="check"><input type="${editing ? 'radio' : 'checkbox'}" name="cls" value="${esc(c)}" ${pickCls.includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div>
              </div>
              <label class="field span-2"><span>교재</span><input type="text" name="book" list="bookList" required placeholder="예) 쎈 중2-1" value="${esc(editing?.book || '')}"><datalist id="bookList">${books.map((b) => `<option value="${esc(b)}">`).join('')}</datalist></label>
              <label class="field span-2"><span>단원 (선택)</span><input type="text" name="chapter" placeholder="예) 3. 일차함수" value="${esc(editing?.chapter || '')}"></label>
            </div>
            <div class="vid-helper">
              <div class="vid-helper-head">
                <b>⏱ 시간 찍기 도우미</b>
                <span class="muted small">영상을 틀어 두고 새 문제 풀이가 시작될 때 버튼을 누르면 아래 시간표에 한 줄씩 들어가요.</span>
              </div>
              <div class="row wrap" style="gap:8px">
                <input type="text" id="vhUrl" placeholder="유튜브 영상 주소 붙여넣기" style="flex:1;min-width:220px">
                <button type="button" class="btn" id="vhLoad">영상 불러오기</button>
              </div>
              <div class="vid-helper-body hidden" id="vhBody">
                <div class="vid-player"><div id="vhPlayer"></div></div>
                <div class="row wrap" style="gap:8px;align-items:center">
                  <label class="row" style="gap:6px">다음 번호 <input type="text" id="vhNo" value="1" style="width:80px"></label>
                  <button type="button" class="btn btn-primary" id="vhStamp">⏱ 지금 시간 → <span id="vhNoLabel">1</span>번</button>
                  <span class="muted small">단축키: 영상 밖을 한 번 누른 뒤 <kbd>S</kbd></span>
                  <span class="seg" id="vhRate"><button type="button" data-rate="1">1배</button><button type="button" data-rate="1.5">1.5배</button><button type="button" data-rate="2" class="on">2배</button></span>
                </div>
              </div>
            </div>
            <label class="field"><span>시간표 — 유튜브 주소 줄 아래에 「시작 시간 번호」를 한 줄에 하나씩 (영상이 여러 개면 주소 줄을 또 적고 이어서)</span>
              <textarea name="source" rows="9" class="mono" placeholder="https://youtu.be/영상주소\n0:00 1\n3:25 2\n7:10 3\n12:40 5\n\nhttps://youtu.be/다음영상\n0:00 6">${esc(editing?.source || draft?.source || '')}</textarea>
            </label>
            <div id="vidPreview" class="small"></div>
            <div class="form-actions">
              ${editing ? '<a class="btn" href="#videos">취소</a>' : ''}
              <button class="btn btn-primary">${editing ? '저장' : '등록하기'}</button>
            </div>
          </form>
        </details>
        <div class="card stack" style="padding:12px 16px">
          <div class="muted small">📌 유튜브에 올릴 때 공개 범위는 <b>일부 공개</b>로 해 주세요 (비공개는 앱에서 재생되지 않아요). 영상은 편집 없이 통째로 올리면 되고, 번호를 누르면 그 구간만 재생돼요.</div>
        </div>
        ${liveClasses.length > 1 || goneClasses.length ? `<div class="filter-bar">${chip('all', '모든 반')}${liveClasses.map((c) => chip(c, c)).join('')}${goneClasses.map((c) => chip(c, `${c} (학생 없음)`)).join('')}</div>` : ''}
        <div class="table-wrap"><table>
          <thead><tr><th>교재 · 단원</th><th>반</th><th>번호</th><th>등록일</th><th></th></tr></thead>
          <tbody>${list.map((v) => {
            const clips = v.clips || [];
            const nos = clips.map((c) => c.no);
            return `<tr>
            <td><b>${esc(v.book)}</b>${v.chapter ? `<div class="muted small">${esc(v.chapter)}</div>` : ''}</td>
            <td><span class="badge">${esc(v.className)}</span></td>
            <td class="small">${clips.length}개 <span class="muted">${esc(nos.slice(0, 8).join(', '))}${nos.length > 8 ? ' …' : ''}</span></td>
            <td class="muted">${UI.fmtDate(v.updatedAt || v.createdAt)}</td>
            <td class="actions"><button class="btn btn-sm" data-play-vid="${v.id}" ${clips.length ? '' : 'disabled'}>▶ 미리보기</button><a class="btn btn-sm" href="#videos/${v.id}">수정</a><button class="btn btn-sm btn-danger" data-del-vid="${v.id}">삭제</button></td>
          </tr>`;
          }).join('') || '<tr><td colspan="5" class="empty">등록된 풀이영상이 없습니다</td></tr>'}</tbody>
        </table></div>`;

      $view.querySelectorAll('[data-vclass]').forEach((b) => { b.onclick = () => { vidClass = b.dataset.vclass; render(); }; });
      $view.querySelectorAll('[data-play-vid]').forEach((b) => {
        b.onclick = () => {
          const v = Store.get('solution_videos', b.dataset.playVid);
          UI.openVideo(v.clips || [], 0, { title: [v.book, v.chapter].filter(Boolean).join(' · ') });
        };
      });
      onClick('[data-del-vid]', async (b) => {
        const v = Store.get('solution_videos', b.dataset.delVid);
        if (!confirm(`「${v.book}${v.chapter ? ' · ' + v.chapter : ''}」 (${v.className}) 풀이영상을 삭제할까요?\n유튜브 영상은 그대로 남아요.`)) return false;
        await Store.remove('solution_videos', v.id);
        if (editId === v.id) location.hash = '#videos';
        UI.toast('삭제했습니다.');
      });

      const form = document.getElementById('vidForm');
      const $src = form.source;
      const $pre = document.getElementById('vidPreview');
      let player = null;

      // 시간표 미리보기: 번호 칩 (누르면 도우미 영상에서 그 시간으로, 영상이 없으면 재생 창)
      const preview = () => {
        const { clips, errors } = UI.parseClips($src.value);
        $pre.innerHTML = `
          ${errors.map((e) => `<div class="vid-err">⚠️ ${esc(e)}</div>`).join('')}
          ${clips.length ? `<div class="muted" style="margin:4px 0">문제 ${clips.length}개 · 영상 ${new Set(clips.map((c) => c.vid)).size}개 — 칩을 누르면 그 시간부터 확인할 수 있어요</div>
          <div class="row wrap" style="gap:6px">${clips.map((c, i) => `<button type="button" class="vid-chip" data-pv="${i}" title="${UI.fmtTime(c.start)}${c.end ? ' ~ ' + UI.fmtTime(c.end) : ' ~ 끝'}"><b>${esc(c.no)}</b> ${UI.fmtTime(c.start)}</button>`).join('')}</div>` : ''}`;
        $pre.querySelectorAll('[data-pv]').forEach((b) => {
          b.onclick = () => {
            const c = clips[Number(b.dataset.pv)];
            if (player && player.getVideoData?.().video_id === c.vid) { player.seekTo(c.start, true); player.playVideo(); }
            else UI.openVideo(clips, Number(b.dataset.pv), { title: '미리보기' });
          };
        });
      };
      $src.oninput = () => { vidBusy = true; preview(); };
      preview();

      // 도우미: YouTube IFrame API 로 영상을 띄우고 현재 시간을 읽음
      const nextNo = (s) => { const m = String(s).match(/^(.*?)(\d+)$/); return m ? m[1] + (Number(m[2]) + 1) : s; };
      const $no = document.getElementById('vhNo');
      const syncNo = () => { document.getElementById('vhNoLabel').textContent = $no.value.trim() || '?'; };
      $no.oninput = syncNo;
      // 시간표 마지막 번호 다음부터
      const last = UI.parseClips($src.value).clips.slice(-1)[0];
      if (last) { $no.value = nextNo(last.no); syncNo(); }
      const lastUrlVid = () => {
        let vid = '';
        $src.value.split('\n').forEach((l) => { const id = UI.ytId(l); if (id) vid = id; });
        return vid;
      };
      document.getElementById('vhUrl').value = lastUrlVid() ? `https://youtu.be/${lastUrlVid()}` : '';

      document.getElementById('vhLoad').onclick = (e) => UI.busy(e.currentTarget, async () => {
        const vid = UI.ytId(document.getElementById('vhUrl').value);
        if (!vid) throw new Error('유튜브 영상 주소를 확인해 주세요.');
        await loadYT();
        document.getElementById('vhBody').classList.remove('hidden');
        vidBusy = true;
        if (player) { player.loadVideoById(vid); return; }
        await new Promise((resolve) => {
          player = new YT.Player('vhPlayer', {
            videoId: vid, playerVars: { rel: 0, playsinline: 1 },
            events: { onReady: () => { player.setPlaybackRate(2); resolve(); } },
          });
        });
      }, '불러오는 중...');
      document.getElementById('vhRate').onclick = (e) => {
        const b = e.target.closest('[data-rate]');
        if (!b || !player) return;
        player.setPlaybackRate(Number(b.dataset.rate));
        document.querySelectorAll('#vhRate button').forEach((x) => x.classList.toggle('on', x === b));
      };
      const stamp = () => {
        if (!player?.getCurrentTime) return UI.toast('먼저 영상을 불러와 주세요.', 'error');
        const no = $no.value.trim();
        if (!no) return UI.toast('번호를 적어 주세요.', 'error');
        const vid = player.getVideoData().video_id;
        let text = $src.value.replace(/\s+$/, '');
        if (lastUrlVid() !== vid) text += `${text ? '\n\n' : ''}https://youtu.be/${vid}`;
        text += `\n${UI.fmtTime(player.getCurrentTime())} ${no}`;
        $src.value = text + '\n';
        $src.scrollTop = $src.scrollHeight;
        $no.value = nextNo(no); syncNo();
        preview();
      };
      document.getElementById('vhStamp').onclick = stamp;
      // S 키로 찍기 (글자 입력 칸에 있을 때는 제외)
      if (keyHandler) document.removeEventListener('keydown', keyHandler);
      keyHandler = (e) => {
        if (!document.getElementById('vhStamp')) { document.removeEventListener('keydown', keyHandler); keyHandler = null; return; }
        if ((e.key === 's' || e.key === 'S') && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && player) {
          e.preventDefault(); stamp();
        }
      };
      document.addEventListener('keydown', keyHandler);

      onSubmit(form, async (f) => {
        const classes = [...f.querySelectorAll('[name=cls]:checked')].map((x) => x.value);
        if (!classes.length) throw new Error('반을 골라 주세요.');
        const { clips, errors } = UI.parseClips(f.source.value);
        if (errors.length) throw new Error(errors[0]);
        if (!clips.length) throw new Error('시간표에 번호를 하나 이상 적어 주세요.');
        const row = { book: f.book.value.trim(), chapter: f.chapter.value.trim(), clips, source: f.source.value.trim() };
        if (editing) {
          await Store.update('solution_videos', editing.id, { ...row, className: classes[0] });
          location.hash = '#videos';
          UI.toast('저장했습니다.');
        } else {
          for (const c of classes) await Store.insert('solution_videos', { ...row, className: c });
          if (draft) history.replaceState(null, '', '#videos'); // 다시 그릴 때 초안이 또 채워지지 않게
          UI.toast(`풀이영상을 등록했습니다.${classes.length > 1 ? ` (${classes.length}개 반)` : ''}`);
        }
      }, '저장 중...');
    },

    /* ---------- 공지사항 ---------- */
    notices(editId) {
      const editing = editId ? Store.get('notices', editId) : null;
      const list = Store.all('notices').slice().sort((a, b) => (b.pinned - a.pinned) || byNewest(a, b));
      $view.innerHTML = `
        <details class="card form-card" ${editing || !list.length ? 'open' : ''}>
          <summary>${editing ? '✏️ 공지 수정' : '＋ 새 공지 작성'}</summary>
          <form id="noticeForm" class="stack">
            <div class="form-grid">
              <label class="field span-2"><span>제목</span><input type="text" name="title" required value="${esc(editing?.title || '')}"></label>
              <label class="field"><span>대상</span><select name="className">${classOptions(editing?.className)}</select></label>
              <label class="field" style="align-self:end;padding-bottom:10px"><span class="check"><input type="checkbox" name="pinned" ${editing?.pinned ? 'checked' : ''}> 📌 상단 고정</span></label>
              <label class="field span-4"><span>내용</span><textarea name="body" rows="6" required>${esc(editing?.body || '')}</textarea></label>
            </div>
            <div class="form-actions">
              ${editing ? '<a class="btn" href="#notices">취소</a>' : ''}
              <button class="btn btn-primary">${editing ? '수정 저장' : '게시하기'}</button>
            </div>
          </form>
        </details>
        <div class="table-wrap"><table>
          <thead><tr><th>제목</th><th>대상</th><th>게시일</th><th></th></tr></thead>
          <tbody>${list.map((n) => `<tr>
            <td>${n.pinned ? '<span class="badge badge-danger">📌 고정</span> ' : ''}<b>${esc(n.title)}</b><div class="muted small ellipsis" style="max-width:520px">${esc(n.body)}</div></td>
            <td><span class="badge">${esc(n.className)}</span></td>
            <td class="muted">${UI.fmtDate(n.createdAt)}</td>
            <td class="actions">
              <button class="btn btn-sm" data-pin="${n.id}">${n.pinned ? '고정 해제' : '고정'}</button>
              <a class="btn btn-sm" href="#notices/${n.id}">수정</a>
              <button class="btn btn-sm btn-danger" data-del-notice="${n.id}">삭제</button>
            </td></tr>`).join('') || '<tr><td colspan="4" class="empty">공지가 없습니다</td></tr>'}</tbody>
        </table></div>`;

      onSubmit(document.getElementById('noticeForm'), async (f) => {
        const payload = { title: f.title.value.trim(), className: f.className.value, pinned: f.pinned.checked, body: f.body.value.trim() };
        if (editing) {
          await Store.update('notices', editing.id, payload);
          UI.toast('수정했습니다.');
          history.replaceState(null, '', '#notices');
        } else {
          await Store.insert('notices', payload);
          UI.toast('공지를 게시했습니다.');
        }
      }, '저장 중...');
      onClick('[data-pin]', async (b) => {
        const n = Store.get('notices', b.dataset.pin);
        await Store.update('notices', n.id, { pinned: !n.pinned });
      });
      onClick('[data-del-notice]', async (b) => {
        if (!confirm('이 공지를 삭제할까요?')) return false;
        await Store.remove('notices', b.dataset.delNotice);
        UI.toast('삭제했습니다.');
        history.replaceState(null, '', '#notices');
      });
    },

    /* ---------- 성적 관리 ---------- */
    scores(id) {
      if (id) return scoreEntry(id);
      const liveClasses = Store.classes();
      const allTests = Store.all('tests').slice().sort((a, b) => b.date.localeCompare(a.date));
      // 학생이 없어 사라진 반도 테스트가 남아 있으면 필터에 보여 줌 (한꺼번에 지울 수 있게)
      const goneClasses = [...new Set(allTests.map((t) => t.className))]
        .filter((c) => c && !liveClasses.includes(c)).sort((a, b) => a.localeCompare(b));
      const classes = [...liveClasses, ...goneClasses];
      if (scoreClass !== 'all' && !classes.includes(scoreClass)) scoreClass = 'all';
      const list = scoreClass === 'all' ? allTests : allTests.filter((t) => t.className === scoreClass);
      const chip = (k, label) => `<button class="chip ${scoreClass === k ? 'active' : ''}" data-sclass="${esc(k)}">${esc(label)}</button>`;
      const isGone = goneClasses.includes(scoreClass);
      const listIds = new Set(list.map((t) => t.id));
      const scoreCount = Store.all('scores').filter((s) => listIds.has(s.testId)).length;
      const bulkBar = scoreClass !== 'all' && list.length ? `
        <div class="card row between wrap" style="${isGone ? 'border-color:var(--danger)' : ''}">
          <div class="small">${isGone ? '<span class="badge badge-warn">학생 없는 반</span> ' : ''}<b>${esc(scoreClass)}</b> · 테스트 ${list.length}개 · 입력된 성적 ${scoreCount}건
            ${isGone ? '<div class="muted">이 반에는 이제 학생이 없어요. 필요 없으면 이 반 성적을 한꺼번에 지울 수 있어요.</div>' : ''}</div>
          <button class="btn btn-sm btn-danger" data-del-class-tests>🗑 이 반 성적 모두 삭제</button>
        </div>` : '';
      $view.innerHTML = `
        <details class="card form-card" ${list.length ? '' : 'open'}>
          <summary>＋ 새 테스트 만들기</summary>
          <form id="testForm" class="stack">
            ${noClassHint()}
            <div class="form-grid">
              <label class="field span-2"><span>테스트 이름</span><input type="text" name="title" required placeholder="예) 단원평가 3회 · 인수분해"></label>
              <label class="field"><span>응시 반</span><select name="className" required>${classOptions('', false)}</select></label>
              <label class="field"><span>시험일</span><input type="date" name="date" required value="${UI.todayStr()}"></label>
              <label class="field"><span>만점</span><input type="number" name="maxScore" value="100" min="1" required></label>
            </div>
            ${Store.subjects().length ? '<div class="field" id="newRange"></div>' : ''}
            <div class="form-actions"><button class="btn btn-primary">만들고 성적 입력하기</button></div>
          </form>
        </details>
        ${classes.length > 1 || goneClasses.length ? `<div class="filter-bar">${chip('all', '모든 반')}${liveClasses.map((c) => chip(c, c)).join('')}${goneClasses.map((c) => chip(c, `${c} (학생 없음)`)).join('')}</div>` : ''}
        ${bulkBar}
        <div class="table-wrap"><table>
          <thead><tr><th>테스트</th><th>반</th><th>시험일</th><th>입력</th><th>평균</th><th>최고 / 최저</th><th></th></tr></thead>
          <tbody>${list.map((t) => {
            const st = Store.testStats(t.id);
            const total = Store.studentsFor(t.className).length;
            return `<tr>
              <td><a class="title-link" href="#scores/${t.id}">${esc(t.title)}</a>${t.unitIds.length ? `<div class="muted small">범위 · ${esc(Store.testUnits(t).map((u) => u.title).join(", "))}</div>` : ""}</td>
              <td><span class="badge">${esc(t.className)}</span></td>
              <td class="muted">${UI.fmtDate(t.date)}</td>
              <td>${total ? `${st.count} / ${total} ${st.count < total ? '<span class="badge badge-warn">미입력</span>' : '<span class="badge badge-success">완료</span>'}` : `${st.count}건 <span class="badge">학생 없음</span>`}</td>
              <td><b>${st.avg ?? '-'}</b> <span class="muted small">/ ${t.maxScore}</span></td>
              <td class="muted">${st.max ?? '-'} / ${st.min ?? '-'}</td>
              <td class="actions"><a class="btn btn-sm btn-primary" href="#scores/${t.id}">성적·피드백 입력</a><button class="btn btn-sm btn-danger" data-del-test="${t.id}">삭제</button></td>
            </tr>`;
          }).join('') || '<tr><td colspan="7" class="empty">테스트가 없습니다</td></tr>'}</tbody>
        </table></div>`;

      $view.querySelectorAll('[data-sclass]').forEach((b) => b.onclick = () => { scoreClass = b.dataset.sclass; render(); });
      const form = document.getElementById('testForm');
      if (scoreClass !== 'all' && !isGone) form.className.value = scoreClass;

      // 시험 범위 (선택): 응시 반에 연결된 과목 단원이 먼저 나옴
      const rangeEl = document.getElementById('newRange');
      const newSel = new Set();
      let newSubj = '';
      let subjTouched = false;
      const drawNewRange = () => {
        if (!rangeEl) return;
        const all = Store.subjects();
        if (!subjTouched) newSubj = Store.subjectOf(form.className.value) || newSubj || all[0];
        const picked = Store.all('units').filter((u) => newSel.has(u.id))
          .sort((a, b) => a.subject.localeCompare(b.subject) || a.seq - b.seq);
        rangeEl.innerHTML = `
          <span>시험 범위 (선택 · 나중에 성적 입력 화면에서 바꿀 수 있어요)</span>
          <div class="rep-pick">
            <div><span class="pick-h">과목</span>
              <select class="ask-select" data-new-subj>${all.map((x) => `<option ${x === newSubj ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
              <span class="muted small">${picked.length ? `고른 단원: ${esc(picked.map((u) => u.title).join(', '))}` : '단원을 고르지 않으면 범위 없이 만들어져요'}</span></div>
            <div>${Store.unitsOf(newSubj).map((u) => `
              <label class="check"><input type="checkbox" data-new-unit="${u.id}" ${newSel.has(u.id) ? 'checked' : ''}> ${esc(u.title)}</label>`).join('') || '<span class="muted small">이 과목에 단원이 없어요</span>'}</div>
          </div>`;
        rangeEl.querySelector('[data-new-subj]').onchange = (e) => { newSubj = e.target.value; subjTouched = true; drawNewRange(); };
        rangeEl.querySelectorAll('[data-new-unit]').forEach((cb) => cb.onchange = () => {
          if (cb.checked) newSel.add(cb.dataset.newUnit); else newSel.delete(cb.dataset.newUnit);
          drawNewRange();
        });
      };
      // 반을 바꾸면 그 반 과목으로 (직접 과목을 고른 뒤에는 그대로)
      form.className.addEventListener('change', () => {
        const subj = Store.subjectOf(form.className.value);
        if (subj && !subjTouched) {
          // 다른 과목 반으로 바꾸면 앞 반 과목에서 고른 단원은 뺌
          Store.all('units').forEach((u) => { if (u.subject !== subj) newSel.delete(u.id); });
        }
        drawNewRange();
      });
      drawNewRange();

      form.onsubmit = (e) => {
        e.preventDefault();
        UI.busy(e.submitter, async () => {
          const row = { title: form.title.value.trim(), className: form.className.value, date: form.date.value, maxScore: Number(form.maxScore.value) };
          const unitIds = Store.all('units').filter((u) => newSel.has(u.id))
            .sort((a, b) => a.subject.localeCompare(b.subject) || a.seq - b.seq).map((u) => u.id);
          if (unitIds.length) row.unitIds = unitIds;
          const t = await Store.insert('tests', row);
          location.hash = '#scores/' + t.id;
        }, '만드는 중...');
      };
      onClick('[data-del-test]', async (b) => {
        if (!confirm('이 테스트와 입력된 성적을 모두 삭제할까요?')) return false;
        await Store.remove('tests', b.dataset.delTest); // 성적은 DB에서 자동 삭제
        UI.toast('삭제했습니다.');
      });
      onClick('[data-del-class-tests]', async () => {
        const name = scoreClass;
        const answer = prompt(`「${name}」 반의 테스트 ${list.length}개와 입력된 성적 ${scoreCount}건을 모두 삭제합니다.\n학생·학부모 앱의 성적 기록에서도 사라지고 되돌릴 수 없어요.\n\n계속하려면 반 이름 「${name}」 을(를) 그대로 입력하세요.`);
        if (answer === null) return false;
        if (answer.trim() !== name) { UI.toast('반 이름이 맞지 않아 삭제하지 않았어요.', 'error'); return false; }
        await Store.removeTests(list.map((t) => t.id));
        scoreClass = 'all';
        UI.toast(`「${name}」 반 테스트 ${list.length}개를 삭제했어요.`);
      });
    },

    /* ---------- 학생 관리 ---------- */
    students(id) {
      if (id) return studentEdit(id);
      const list = Store.all('students').slice().sort((a, b) => Store.classLabel(a).localeCompare(Store.classLabel(b)) || a.name.localeCompare(b.name));
      $view.innerHTML = `
        <details class="card form-card" ${list.length ? '' : 'open'}>
          <summary>＋ 학생 계정 만들기</summary>
          <form id="stuForm" class="stack">
            <div class="form-grid">
              <label class="field"><span>이름</span><input type="text" name="name" required></label>
              <label class="field"><span>학교</span><input type="text" name="school" placeholder="예) 부일고"></label>
              <label class="field span-2"><span>학부모 연락처</span><input type="tel" name="parentPhone" placeholder="010-1234-5678" inputmode="tel"></label>
              ${classPicker()}
              <label class="field"><span>로그인 아이디 (영문·숫자)</span><input type="text" name="loginId" required pattern="[A-Za-z0-9._\\-]{3,30}" title="영문, 숫자 3~30자" autocapitalize="off" placeholder="예) minjun08"></label>
              <label class="field"><span>초기 비밀번호 (6자 이상)</span><input type="text" name="password" required minlength="6" autocomplete="off"></label>
            </div>
            <div class="form-actions"><button class="btn btn-primary">계정 만들기</button></div>
          </form>
        </details>
        ${Store.classes().length ? `
        <details class="card form-card">
          <summary>🏷️ 반 관리 (이름 바꾸기)</summary>
          <div class="table-wrap" style="margin-top:10px"><table>
            <thead><tr><th>반</th><th>학생</th><th>숙제</th><th>테스트</th><th></th></tr></thead>
            <tbody>${Store.classes().map((c) => `<tr>
              <td><span class="badge">${esc(c)}</span></td>
              <td>${Store.studentsFor(c).length}명</td>
              <td>${Store.where('assignments', (a) => a.className === c).length}개</td>
              <td>${Store.where('tests', (t) => t.className === c).length}개</td>
              <td class="actions"><button class="btn btn-sm" data-rename="${esc(c)}">이름 바꾸기</button></td>
            </tr>`).join('')}</tbody>
          </table></div>
          <p class="muted small">이름을 바꾸면 학생들의 반과 그 반의 숙제·자료·공지·테스트도 함께 새 이름으로 바뀌어요. 이미 있는 반 이름을 적으면 두 반이 하나로 합쳐져요.</p>
        </details>` : ''}
        <div class="table-wrap"><table>
          <thead><tr><th>이름</th><th>아이디</th><th>학교</th><th>반</th><th>학부모 연락처</th><th>숙제 제출</th><th>최근 점수</th><th></th></tr></thead>
          <tbody>${list.map((s) => {
            const hw = Store.where('assignments', (a) => Store.targets(a, s.classNames));
            const done = hw.filter((a) => Store.submissionOf(a.id, s.id)).length;
            // 최근 점수는 반별로 따로
            const lastOf = (c) => Store.where('tests', (t) => t.className === c).sort((a, b) => b.date.localeCompare(a.date))
              .map((t) => ({ t, sc: Store.scoreOf(t.id, s.id) })).find((x) => hasScore(x.sc));
            const lasts = s.classNames.map((c) => ({ c, x: lastOf(c) })).filter((r) => r.x);
            const multi = s.classNames.length > 1;
            return `<tr>
              <td><b>${esc(s.name)}</b></td>
              <td class="muted">${esc(s.loginId)}</td>
              <td>${esc(s.school)}</td>
              <td>${classBadges(s)}</td>
              <td>${s.parentPhone ? esc(UI.fmtPhone(s.parentPhone)) : '<span class="badge badge-warn">미등록</span>'}${Store.parentsOf(s.id).length ? ' <span class="badge badge-primary" title="학부모 앱 계정 있음">📱 앱</span>' : ''}</td>
              <td>${done} / ${hw.length}</td>
              <td>${lasts.length ? lasts.map(({ c, x }) => `<div>${multi ? `<span class="muted small">${esc(c)}</span> ` : ''}<b>${x.sc.score}</b> <span class="muted small">${esc(x.t.title)}</span></div>`).join('') : '<span class="muted">-</span>'}</td>
              <td class="actions"><a class="btn btn-sm" href="#students/${s.id}/scores">📊 성적</a><a class="btn btn-sm" href="#weak/${s.id}">🔍 취약</a><a class="btn btn-sm" href="#students/${s.id}">수정</a><button class="btn btn-sm" data-pw="${s.id}">비밀번호 변경</button><button class="btn btn-sm btn-danger" data-del-stu="${s.id}">삭제</button></td>
            </tr>`;
          }).join('') || '<tr><td colspan="8" class="empty">등록된 학생이 없습니다</td></tr>'}</tbody>
        </table></div>`;

      onSubmit(document.getElementById('stuForm'), async (f) => {
        await Store.createStudent({
          name: f.name.value.trim(), school: f.school.value.trim(), classNames: readClasses(f),
          loginId: f.loginId.value.trim(), password: f.password.value, parentPhone: UI.phoneDigits(f.parentPhone.value),
        });
        UI.toast(`${f.name.value.trim()} 학생 계정을 만들었습니다.`);
      }, '만드는 중...');
      onClick('[data-rename]', async (b) => {
        const oldName = b.dataset.rename;
        const input = prompt(`'${oldName}' 반의 새 이름`, oldName);
        if (input === null) return false;
        const newName = input.trim();
        if (!newName || newName === oldName) return false;
        if (newName === '전체') { UI.toast("'전체'는 반 이름으로 쓸 수 없어요.", 'error'); return false; }
        if (Store.classes().includes(newName)
          && !confirm(`'${newName}' 반이 이미 있어요. 두 반을 하나로 합칠까요?\n('${oldName}'의 학생·숙제·테스트가 모두 '${newName}'(으)로 옮겨져요)`)) return false;
        await Store.renameClass(oldName, newName);
        UI.toast(`'${oldName}' → '${newName}' 으로 바꿨어요.`);
      });
      onClick('[data-pw]', async (b) => {
        const pw = prompt(`${studentName(b.dataset.pw)} 학생의 새 비밀번호 (6자 이상)`);
        if (pw === null) return false;
        if (pw.length < 6) { UI.toast('비밀번호는 6자 이상이어야 해요.', 'error'); return false; }
        await Store.setStudentPassword(b.dataset.pw, pw);
        UI.toast('비밀번호를 변경했습니다.');
        return false;
      });
      onClick('[data-del-stu]', async (b) => {
        if (!confirm(`${studentName(b.dataset.delStu)} 학생 계정을 삭제할까요?\n제출물과 성적도 함께 삭제되며 되돌릴 수 없습니다.`)) return false;
        await Store.deleteStudent(b.dataset.delStu);
        UI.toast('삭제했습니다.');
      });
    },

    /* ---------- 학부모 리포트 (주간 / 월간) ---------- */
    reports() {
      const classes = Store.classes();
      if (!rep.className || (rep.className !== '전체' && !classes.includes(rep.className))) rep.className = classes[0] || '전체';
      const students = Store.studentsFor(rep.className);
      const noPhone = students.filter((s) => !s.parentPhone).length;
      const weekly = rep.kind === 'weekly';
      const per = period();
      const noUnits = !Store.all('units').length;
      const tab = (k, label) => `<button type="button" class="${rep.kind === k ? 'on' : ''}" data-kind="${k}">${label}</button>`;
      const closingShort = (rep.closing || '').trim() || '없음';

      $view.innerHTML = `
        <section class="card rep-bar" id="repOptions">
          <div class="rep-row">
            <div class="seg rep-kind">${tab('weekly', '📅 주간')}${tab('monthly', '🗓️ 월간')}</div>
            <select name="className" class="rep-class" aria-label="반">${classOptions(rep.className)}</select>
            ${weekly ? `
            <div class="rep-period">
              <button type="button" class="btn btn-sm" data-week="-1" title="이전 주">◀</button>
              <span><b>${ReportText.weekLabel(per.from)}</b> <span class="muted">${md(per.from)}(월) ~ ${md(per.to)}(일)</span></span>
              <button type="button" class="btn btn-sm" data-week="1" title="다음 주">▶</button>
              ${rep.weekFrom !== ReportText.lastWeek().from ? '<button type="button" class="btn btn-sm" data-week="0">지난주로</button>' : ''}
            </div>` : `
            <div class="rep-period">
              <input type="month" name="month" value="${rep.month}" aria-label="월">
              <span class="muted">${md(per.from)} ~ ${md(per.to)}</span>
            </div>`}
            <span class="muted small rep-count">학생 ${students.length}명</span>
          </div>
          <div class="rep-row rep-sub">
            <label class="rep-opt">호칭 <select name="honor">${[['', '없음'], ['어머님', '어머님'], ['아버님', '아버님'], ['어머님, 아버님', '어머님, 아버님']].map(([v, t]) => `<option value="${v}" ${v === rep.honor ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="check rep-opt"><input type="checkbox" name="fb" ${rep.fb ? 'checked' : ''}> 선생님 피드백 넣기</label>
            <details class="rep-more" data-ui="closing" ${rep.ui.closing ? 'open' : ''}>
              <summary>✏️ 마무리 문구 <span class="muted ellipsis">${esc(closingShort)}</span></summary>
              <textarea name="closing" rows="2" placeholder="항상 리포트 맨 끝에 들어가요">${esc(rep.closing)}</textarea>
            </details>
            <details class="rep-more" data-ui="help" ${rep.ui.help ? 'open' : ''}>
              <summary>ℹ️ 도움말</summary>
              <p class="muted small">${weekly
                ? '주간 리포트는 지난주 테스트·숙제 중 <b>체크한 것만</b> 들어가고, 🔍 취약 체크에 적은 단원별 약점이 상담하는 말투로 정리돼요. 문장 표현은 매주 자동으로 바뀌고, [🔄 다른 문구]를 누르면 다른 표현으로 다시 만들어져요. 최근 4주 동안 성적이 입력되지 않은(결시) 테스트가 2번 이상인 학생은 <b>참석 독려 문구</b>가 자동으로 들어가요 (카드의 '결시' 체크를 끄면 빠져요).'
                : '월간 리포트는 그 달의 숙제 제출 여부와 테스트 성적을 정리해요. 그 달 결시(성적 미입력)가 2번 이상이면 참석 독려 문구가 자동으로 들어가요.'} 아래 글은 보내기 전에 직접 고칠 수 있어요 (체크를 바꾸거나 [다른 문구]를 누르면 고친 내용은 다시 만들어져요).</p>
            </details>
          </div>
          ${weekly && noUnits ? '<p class="small" style="color:var(--warn)">⚠️ 아직 과목·단원이 없어요. <a href="#weak" style="color:var(--primary);font-weight:700">🔍 취약 체크</a> 메뉴에서 과목과 단원을 먼저 등록하면 학생별 취약 부분을 넣을 수 있어요.</p>' : ''}
        </section>
        ${noPhone ? `<p class="small" style="color:var(--warn)">⚠️ 학부모 연락처가 없는 학생이 ${noPhone}명 있어요. 이름 옆 [연락처 등록]을 눌러 추가하세요.</p>` : ''}
        <div class="rep-grid">
          ${students.map((s) => {
            const last = Store.where('report_logs', (l) => l.studentId === s.id && (!l.kind || l.kind === rep.kind)).sort(byNewest)[0];
            const hasApp = Store.parentsOf(s.id).length > 0;
            return `
            <div class="card sub-card" data-card="${s.id}">
              <div class="row between">
                <span class="who">${esc(s.name)} <span class="muted small" style="font-weight:500">${esc(Store.classLabel(s))}</span></span>
                ${s.parentPhone ? `<span class="small">📞 ${esc(UI.fmtPhone(s.parentPhone))}</span>` : `<a class="btn btn-sm" href="#students/${s.id}">연락처 등록</a>`}
              </div>
              ${weekly ? pickBox(s) : ''}
              <textarea class="report-text" rows="${weekly ? 16 : 12}" data-text="${s.id}">${esc(buildReport(s))}</textarea>
              <div class="row between wrap">
                <span class="muted small" data-last="${s.id}">${lastText(last)}</span>
                <span class="row wrap">
                  <button class="btn btn-sm" data-shuffle="${s.id}" title="같은 내용을 다른 표현으로 다시 만들어요">🔄 다른 문구</button>
                  <button class="btn btn-sm" data-copy="${s.id}">📋 복사</button>
                  <button class="btn btn-sm btn-kakao" data-kakao="${s.id}" title="${hasApp && kakaoReady() ? '카카오톡 대화방을 골라 [리포트 보기] 링크를 보내요 (리포트는 학부모 앱에 저장)' : '학부모 앱 계정이 없으면 리포트 글을 공유/복사해요'}">💛 카톡 보내기</button>
                  ${s.parentPhone ? `<a class="btn btn-sm" data-sms="${s.id}" href="#">💬 문자</a>` : ''}
                  ${hasApp ? `<button class="btn btn-sm btn-primary" data-app="${s.id}">📱 학부모 앱으로 보내기</button>`
                    : `<a class="btn btn-sm" href="#students/${s.id}" title="학부모 앱 계정을 만들면 앱으로 바로 보낼 수 있어요">📱 앱 계정 만들기</a>`}
                </span>
              </div>
            </div>`;
          }).join('') || '<div class="empty">학생이 없습니다</div>'}
        </div>`;

      // 옵션 변경 → 문구 다시 만들기
      $view.querySelectorAll('[data-kind]').forEach((b) => b.onclick = () => { rep.kind = b.dataset.kind; lsSet('lms_report_kind', rep.kind); render(); });
      const opt = document.getElementById('repOptions');
      opt.querySelector('[name=className]').onchange = (e) => { rep.className = e.target.value; render(); };
      opt.querySelector('[name=honor]').onchange = (e) => { rep.honor = e.target.value; lsSet('lms_report_honor', rep.honor); render(); };
      opt.querySelector('[name=fb]').onchange = (e) => { rep.fb = e.target.checked; render(); };
      const mon = opt.querySelector('[name=month]');
      if (mon) mon.onchange = () => { if (mon.value) { rep.month = mon.value; render(); } };
      opt.querySelector('[name=closing]').onchange = (e) => { rep.closing = e.target.value; lsSet('lms_report_closing', rep.closing); render(); };
      opt.querySelectorAll('details[data-ui]').forEach((d) => d.ontoggle = () => { rep.ui[d.dataset.ui] = d.open; });
      opt.querySelectorAll('[data-week]').forEach((b) => b.onclick = () => {
        const n = Number(b.dataset.week);
        rep.weekFrom = n ? ReportText.addDays(rep.weekFrom, 7 * n) : ReportText.lastWeek().from;
        render();
      });

      // 카드 안 체크 → 그 학생 글만 다시 만들기 (다른 학생 카드에서 고친 글은 그대로)
      const redraw = (sid) => { $view.querySelector(`[data-text="${sid}"]`).value = buildReport(Store.get('students', sid)); };
      $view.querySelectorAll('[data-pick]').forEach((cb) => cb.onchange = () => {
        const [sid, key] = cb.dataset.pick.split('|');
        if (key === 'weakOn') rep.weakOn[sid] = cb.checked;
        else rep.off[sid + '|' + key] = !cb.checked;
        redraw(sid);
      });
      $view.querySelectorAll('[data-shuffle]').forEach((b) => b.onclick = () => {
        const sid = b.dataset.shuffle;
        rep.shuffle[sid] = (rep.shuffle[sid] || 0) + 1;
        redraw(sid);
      });

      const textOf = (sid) => $view.querySelector(`[data-text="${sid}"]`).value;
      const logSend = async (sid, channel, extra = {}) => {
        const row0 = { ...extra, studentId: sid, channel, periodStart: per.from, periodEnd: per.to, content: textOf(sid), kind: rep.kind };
        try {
          let row;
          try { row = await Store.insert('report_logs', row0); }
          catch (e) {
            // weekly-report.sql 실행 전이면 kind 칸이 없음 → 빼고 저장
            if (!/kind/i.test(e.message || '')) throw e;
            const { kind, ...rest } = row0;
            row = await Store.insert('report_logs', rest);
          }
          const el = $view.querySelector(`[data-last="${sid}"]`);
          if (el) el.textContent = lastText(row);
        } catch (e) {
          // kakao 채널은 supabase/kakao-share.sql 실행 전이면 거부됨 → 복사로 기록
          if (channel === 'kakao') return logSend(sid, 'copy');
          console.error(e);
          if (channel === 'app') throw e; // 앱 발송 실패는 알려야 함
        }
      };
      const label = weekly ? `주간 학습 리포트(${ReportText.weekLabel(per.from)})` : `${Number(per.from.slice(5, 7))}월 월간 리포트`;
      $view.querySelectorAll('[data-kakao]').forEach((b) => b.onclick = async () => {
        const sid = b.dataset.kakao;
        const s = Store.get('students', sid);
        const text = textOf(sid);

        // 1) 카카오 공식 공유: 카톡 친구·대화방 선택 창 → 요약 + [리포트 보기] 버튼 (학부모 앱 리포트로 연결)
        //    본문은 200자 제한이라 리포트 전체는 학부모 앱에 'app' 기록으로 저장 (읽음 표시도 됨)
        const kakao = kakaoReady();
        if (kakao && Store.parentsOf(sid).length) {
          const id = crypto.randomUUID();
          // 관리자 주소가 /class/admin.html 이든 /class/admin 이든 같은 폴더의 student.html 로
          const url = new URL('student.html#reports/' + id, location.href).href;
          const msg = `[안강엽T] ${s.name} 학생 ${label}가 도착했어요.\n아래 [리포트 보기]를 눌러 학부모 앱에서 확인해 주세요.`;
          try {
            // 팝업이 막히지 않도록 클릭 직후 바로 띄우고, 기록은 그다음에 저장
            kakao.Share.sendDefault({
              objectType: 'text', text: msg.slice(0, 200), buttonTitle: '리포트 보기',
              link: { webUrl: url, mobileWebUrl: url },
            });
          } catch (e) {
            console.error(e);
            return UI.toast('카카오톡 공유 창을 열지 못했어요: ' + UI.errMsg(e), 'error');
          }
          try { await logSend(sid, 'app', { id }); }
          catch (e) { UI.toast('리포트 저장에 실패했어요. 학부모님이 링크를 열어도 안 보일 수 있어요: ' + UI.errMsg(e), 'error'); }
          return;
        }

        // 2) 학부모 앱 계정이 없거나 카카오 키가 없을 때: 리포트 전체 글을 공유/복사
        // 휴대폰(터치 기기)은 공유 창 → 카카오톡 선택. PC 공유 창에는 카카오톡이 잘 안 나와서 복사로 처리
        const mobile = window.matchMedia && matchMedia('(pointer: coarse)').matches;
        if (navigator.share && mobile) {
          try {
            await navigator.share({ text });
            logSend(sid, 'kakao');
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return; // 공유 창을 닫음
          }
        }
        const ok = await UI.copyText(text);
        if (!ok) return UI.toast('복사에 실패했어요. 직접 선택해서 복사해주세요.', 'error');
        UI.toast(kakao ? '학부모 앱 계정이 없어서 리포트 글을 복사했어요. 카카오톡 대화방에 붙여넣으세요 (Ctrl+V).'
          : '복사했어요. 카카오톡 대화방에 붙여넣으세요 (Ctrl+V).');
        logSend(sid, 'kakao');
      });
      $view.querySelectorAll('[data-app]').forEach((b) => b.onclick = () => {
        const s = Store.get('students', b.dataset.app);
        if (!confirm(`${s.name} 학생 학부모님 앱으로 이 ${weekly ? '주간' : '월간'} 리포트를 보낼까요?\n(보낸 뒤에는 학부모님 앱에 바로 표시돼요)`)) return;
        UI.busy(b, async () => {
          await logSend(s.id, 'app');
          UI.toast('학부모 앱으로 보냈어요.');
        }, '보내는 중...');
      });
      $view.querySelectorAll('[data-copy]').forEach((b) => b.onclick = async () => {
        const ok = await UI.copyText(textOf(b.dataset.copy));
        if (!ok) return UI.toast('복사에 실패했어요. 직접 선택해서 복사해주세요.', 'error');
        UI.toast('복사했어요. 카카오톡 등에 붙여넣으세요.');
        logSend(b.dataset.copy, 'copy');
      });
      $view.querySelectorAll('[data-sms]').forEach((a) => a.onclick = (e) => {
        const s = Store.get('students', a.dataset.sms);
        a.href = UI.smsHref(s.parentPhone, textOf(s.id)); // 클릭 순간의 (수정된) 문구로 링크 생성
        logSend(s.id, 'sms');
      });
    },

    /* ---------- 취약 체크 (과목·단원 + 학생별 취약 단원) ---------- */
    weak(id) {
      if (id) return weakStudent(id);
      const subjects = Store.subjects();
      const classes = Store.classes();
      if (weakClass !== 'all' && !classes.includes(weakClass)) weakClass = 'all';
      const students = weakClass === 'all' ? Store.studentsFor('전체') : Store.studentsFor(weakClass);
      const editing = weakEdit !== null;
      const editRows = editing && weakEdit ? Store.unitsOf(weakEdit) : [];
      const unitText = editRows.map((u) => u.title + (u.points.length ? ': ' + u.points.join(', ') : '')).join('\n');
      const chip = (k, label) => `<button class="chip ${weakClass === k ? 'active' : ''}" data-wclass="${esc(k)}">${esc(label)}</button>`;
      const LV = { weak: 0, improving: 0 };

      $view.innerHTML = `
        <section class="card stack">
          <div class="row between wrap">
            <div class="card-title" style="margin:0">📚 과목·단원 <span class="muted small" style="font-weight:500">단원마다 '세부 유형'을 적어 두면 학생별로 콕 집어 체크할 수 있어요</span></div>
            ${editing ? '' : '<button class="btn btn-sm btn-primary" data-unit-new>＋ 과목 추가</button>'}
          </div>
          ${subjects.length ? `<div class="table-wrap"><table>
            <thead><tr><th>과목</th><th>단원</th><th>연결된 반</th><th></th></tr></thead>
            <tbody>${subjects.map((sub) => {
              const us = Store.unitsOf(sub);
              const cls = Store.all('class_subjects').filter((x) => x.subject === sub).map((x) => x.className);
              return `<tr>
                <td><b>${esc(sub)}</b></td>
                <td class="small">${us.length}개 <span class="muted">· ${esc(us.slice(0, 4).map((u) => u.title).join(', '))}${us.length > 4 ? ' …' : ''}</span></td>
                <td>${cls.map((c) => `<span class="badge">${esc(c)}</span>`).join(' ') || '<span class="muted small">-</span>'}</td>
                <td class="actions"><button class="btn btn-sm" data-unit-edit="${esc(sub)}">단원 편집</button><button class="btn btn-sm btn-danger" data-unit-del="${esc(sub)}">삭제</button></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>` : (editing ? '' : '<p class="muted small">아직 과목이 없어요. [＋ 과목 추가]를 눌러 지금 가르치는 과목과 단원을 등록하세요. 2022 개정 교육과정 기본 단원을 불러와서 고쳐 쓸 수도 있어요.</p>')}
          ${editing ? `
          <form id="unitForm" class="stack" style="border-top:1px solid var(--line);padding-top:14px">
            <div class="form-grid">
              <label class="field span-2"><span>과목 이름</span><input type="text" name="subject" required value="${esc(weakEdit)}" placeholder="예) 공통수학1, 중2-1, 수학II"></label>
              <label class="field span-2"><span>기본 단원 불러오기 (2022 개정 · 교재에 맞게 고쳐 쓰세요)</span>
                <select name="preset"><option value="">선택…</option>${Object.keys(UNIT_PRESETS).map((k) => `<option>${esc(k)}</option>`).join('')}</select></label>
              <label class="field span-4"><span>단원 목록 — 한 줄에 단원 하나, <b>단원 이름: 세부 유형, 세부 유형</b></span>
                <textarea name="units" rows="12" required placeholder="이차방정식: 근의 공식, 판별식, 근과 계수의 관계&#10;이차방정식과 이차함수: x축과의 위치 관계, 최대·최소">${esc(unitText)}</textarea></label>
            </div>
            <p class="muted small">이름이 같은 단원은 학생 취약 체크가 그대로 남아요. 목록에서 지운 단원은 그 단원의 취약 체크도 함께 지워져요.</p>
            <div class="form-actions"><button type="button" class="btn" data-unit-cancel>취소</button><button class="btn btn-primary">저장</button></div>
          </form>` : ''}
        </section>

        ${classes.length && subjects.length ? `
        <section class="card stack">
          <div class="card-title" style="margin:0">🔗 반별 지금 배우는 과목 <span class="muted small" style="font-weight:500">학생의 취약 체크 화면에 이 과목 단원이 먼저 나와요</span></div>
          <div class="row wrap" style="gap:10px 18px">${classes.map((c) => `
            <label class="row" style="gap:6px"><span class="badge">${esc(c)}</span>
              <select class="ask-select" data-csub="${esc(c)}"><option value="">(선택 안 함)</option>${subjects.map((x) => `<option ${Store.subjectOf(c) === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
            </label>`).join('')}</div>
        </section>` : ''}

        ${subjects.length ? `
        ${classes.length > 1 ? `<div class="filter-bar">${chip('all', '모든 반')}${classes.map((c) => chip(c, c)).join('')}</div>` : ''}
        <div class="table-wrap"><table>
          <thead><tr><th>학생</th><th>반</th><th>지금 취약한 단원</th><th>최근 체크</th><th></th></tr></thead>
          <tbody>${students.map((s) => {
            const ws = Store.weakOf(s.id).map((w) => ({ w, u: Store.get('units', w.unitId) })).filter((x) => x.u && x.w.level in LV);
            const lastAt = Store.weakOf(s.id).map((w) => w.updatedAt || w.createdAt).sort().pop();
            return `<tr>
              <td><b>${esc(s.name)}</b></td>
              <td>${classBadges(s)}</td>
              <td class="small">${ws.map(({ w, u }) => `<span class="badge ${w.level === 'weak' ? 'badge-danger' : 'badge-warn'}">${esc(u.title)}</span>`).join(' ') || '<span class="muted">-</span>'}</td>
              <td class="muted small">${lastAt ? UI.fmtDate(lastAt) : '-'}</td>
              <td class="actions"><a class="btn btn-sm btn-primary" href="#weak/${s.id}">🔍 체크하기</a></td>
            </tr>`;
          }).join('') || '<tr><td colspan="5" class="empty">학생이 없습니다</td></tr>'}</tbody>
        </table></div>` : ''}`;

      $view.querySelectorAll('[data-wclass]').forEach((b) => b.onclick = () => { weakClass = b.dataset.wclass; render(); });
      $view.querySelector('[data-unit-new]')?.addEventListener('click', () => { weakEdit = ''; render(); });
      $view.querySelectorAll('[data-unit-edit]').forEach((b) => b.onclick = () => { weakEdit = b.dataset.unitEdit; render(); });
      $view.querySelector('[data-unit-cancel]')?.addEventListener('click', () => { weakEdit = null; render(); });
      onClick('[data-unit-del]', async (b) => {
        const sub = b.dataset.unitDel;
        if (!confirm(`'${sub}' 과목과 단원 ${Store.unitsOf(sub).length}개를 삭제할까요?\n이 과목의 학생 취약 체크도 모두 지워져요.`)) return false;
        await Store.saveUnits(sub, []);
        for (const x of Store.all('class_subjects').filter((r) => r.subject === sub)) await Store.setClassSubject(x.className, '');
        UI.toast('삭제했어요.');
      });
      $view.querySelectorAll('[data-csub]').forEach((sel) => sel.onchange = () => {
        UI.busy(null, async () => { await Store.setClassSubject(sel.dataset.csub, sel.value); UI.toast('저장했어요.'); render(); });
      });
      const form = document.getElementById('unitForm');
      if (form) {
        form.preset.onchange = () => {
          const p = UNIT_PRESETS[form.preset.value];
          if (!p) return;
          if (form.units.value.trim() && !confirm('지금 적힌 단원 목록을 기본 단원으로 바꿀까요?')) { form.preset.value = ''; return; }
          form.units.value = p;
          if (!form.subject.value.trim()) form.subject.value = form.preset.value;
        };
        onSubmit(form, async (f) => {
          const subject = f.subject.value.trim();
          if (!subject) throw new Error('과목 이름을 적어 주세요.');
          if (subject !== weakEdit && Store.subjects().includes(subject)) throw new Error(`'${subject}' 과목이 이미 있어요. 그 과목의 [단원 편집]을 눌러 주세요.`);
          const rows = parseUnits(f.units.value);
          if (!rows.length) throw new Error('단원을 한 줄에 하나씩 적어 주세요.');
          const old = weakEdit || subject;
          const lost = Store.unitsOf(old).filter((u) => !rows.some((r) => r.title === u.title));
          const lostWeak = Store.all('weak_points').filter((w) => lost.some((u) => u.id === w.unitId)).length;
          if (lostWeak && !confirm(`목록에서 빠진 단원(${lost.map((u) => u.title).join(', ')})에 학생 취약 체크가 ${lostWeak}개 있어요. 함께 지울까요?`)) return;
          await Store.saveUnits(subject, rows, old);
          weakEdit = null;
          UI.toast(`'${subject}' 단원 ${rows.length}개를 저장했어요.`);
        }, '저장 중...');
      }
    },

    /* ---------- 질문노트 (by-the-river.github.io/ask 로 들어온 질문) ---------- */
    ask(id) {
      if (id) return askDetail(id);
      if (!ask.loaded && !ask.loading) loadAsk(true);
      const f = ask.filter;
      const chip = (k, label) => `<button class="chip ${f.mode === k ? 'active' : ''}" data-ask-mode="${k}">${label}</button>`;
      const students = Store.all('students').slice().sort((a, b) => a.name.localeCompare(b.name));
      const m = ask.month;

      $view.innerHTML = `
        <section class="card summary-row">
          <div><b>${m ? m.today : '-'}</b><span>오늘 질문</span></div>
          <div><b>${m ? m.count : '-'}</b><span>이번 달 질문</span></div>
          <div><b>${m ? '$' + m.cost.toFixed(2) : '-'}</b><span>이번 달 예상 비용 (약 ${m ? Math.round(m.cost * 1400).toLocaleString() : '-'}원)</span></div>
          <div><b>${m ? m.wrong : '-'}</b><span>이번 달 오답 첨삭</span></div>
        </section>
        <div class="row between wrap">
          <div class="filter-bar">${chip('all', '전체')}${chip('solve', '풀이 요청')}${chip('check', '풀이 첨삭')}${chip('wrong', '오답 판정만')}</div>
          <div class="row">
            <select id="askStudent" class="ask-select">
              <option value="all">모든 질문자</option>
              <option value="members" ${f.student === 'members' ? 'selected' : ''}>학습앱 학생만</option>
              <option value="anon" ${f.student === 'anon' ? 'selected' : ''}>비로그인만</option>
              ${students.map((s) => `<option value="${s.id}" ${f.student === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(Store.classLabel(s))})</option>`).join('')}
            </select>
            <button class="btn btn-sm" id="askReload">↻ 새로고침</button>
          </div>
        </div>
        ${ask.error ? `<p class="small" style="color:var(--danger)">${esc(ask.error)}</p>` : ''}
        <div class="ask-grid">
          ${ask.rows.map(askCard).join('') || `<div class="empty">${ask.loading ? '불러오는 중...' : '아직 들어온 질문이 없어요'}</div>`}
        </div>
        ${ask.hasMore && ask.rows.length ? `<div style="text-align:center"><button class="btn" id="askMore">${ask.loading ? '불러오는 중...' : '더 보기'}</button></div>` : ''}`;

      $view.querySelectorAll('[data-ask-mode]').forEach((b) => b.onclick = () => { ask.filter.mode = b.dataset.askMode; loadAsk(true); });
      document.getElementById('askStudent').onchange = (e) => { ask.filter.student = e.target.value; loadAsk(true); };
      document.getElementById('askReload').onclick = () => loadAsk(true);
      const more = document.getElementById('askMore');
      if (more) more.onclick = () => loadAsk(false);
    },
  };

  /* ---------- 질문노트 데이터 ---------- */
  const ASK_PAGE = 24;
  const ASK_PRICE_IN = 4 / 1e6, ASK_PRICE_OUT = 20 / 1e6; // Claude Opus 5.5 토큰당 달러
  const ask = { rows: [], loaded: false, loading: false, hasMore: true, error: '', month: null, filter: { mode: 'all', student: 'all' } };

  async function loadAsk(reset) {
    const sb = Store.client;
    if (reset) { ask.rows = []; ask.hasMore = true; }
    ask.loading = true; ask.error = '';
    if (location.hash.startsWith('#ask')) render();
    try {
      let q = sb.from('ask_questions').select('*').order('created_at', { ascending: false })
        .range(ask.rows.length, ask.rows.length + ASK_PAGE - 1);
      const f = ask.filter;
      if (f.mode === 'solve' || f.mode === 'check') q = q.eq('mode', f.mode);
      if (f.mode === 'wrong') q = q.eq('mode', 'check').eq('verdict', 'wrong');
      if (f.student === 'members') q = q.not('student_id', 'is', null);
      else if (f.student === 'anon') q = q.is('student_id', null);
      else if (f.student !== 'all') q = q.eq('student_id', f.student);
      const res = await q;
      if (res.error) throw res.error;
      const rows = res.data.map((r) => ({ ...r, images: Array.isArray(r.images) ? r.images : [] }));
      ask.rows = ask.rows.concat(rows);
      ask.hasMore = rows.length === ASK_PAGE;
      if (reset) await loadAskMonth();
    } catch (e) {
      console.error(e);
      ask.error = /ask_questions|images/.test(e.message || '')
        ? '질문 기록을 불러오지 못했어요. supabase/ask-schema.sql, ask-schema-2.sql 을 실행했는지 확인해주세요.'
        : UI.errMsg(e);
    }
    ask.loading = false; ask.loaded = true;
    if (location.hash.startsWith('#ask')) render();
  }

  // 이번 달(한국 시간) 통계
  async function loadAskMonth() {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const res = await Store.client.from('ask_questions').select('created_at, mode, verdict, input_tokens, output_tokens').gte('created_at', from);
    if (res.error) throw res.error;
    const today = UI.todayStr();
    ask.month = res.data.reduce((m, r) => {
      m.count += 1;
      if (Store.toLocalDate(new Date(r.created_at)) === today) m.today += 1;
      if (r.mode === 'check' && r.verdict === 'wrong') m.wrong += 1;
      m.cost += (r.input_tokens || 0) * ASK_PRICE_IN + (r.output_tokens || 0) * ASK_PRICE_OUT;
      return m;
    }, { count: 0, today: 0, wrong: 0, cost: 0 });
  }

  const ASK_VERDICT = { correct: ['정답', 'badge-success'], wrong: ['오답', 'badge-danger'], unclear: ['확인 어려움', 'badge-warn'] };
  function askBadges(r) {
    const v = r.mode === 'check' && ASK_VERDICT[r.verdict];
    return `<span class="badge ${r.mode === 'check' ? 'badge-warn' : 'badge-primary'}">${r.mode === 'check' ? '풀이 첨삭' : '풀이 요청'}</span>`
      + (v ? `<span class="badge ${v[1]}">${v[0]}</span>` : '');
  }
  const askWho = (r) => (r.student_id ? esc(studentName(r.student_id)) : '<span class="muted">비로그인</span>');
  const askPreview = (r) => UI.answerPreview(r.answer);

  function askCard(r) {
    const imgs = r.images || [];
    return `
      <a class="card ask-card" href="#ask/${r.id}">
        <div class="ask-thumbs">
          ${imgs.length ? imgs.slice(0, 4).map((im) => `<div class="ask-thumb ${im.kind}"><img data-file-id="${esc(im.path)}" alt=""></div>`).join('')
            : '<div class="ask-thumb none">사진 없음</div>'}
        </div>
        <div class="row wrap" style="gap:6px">${askBadges(r)}</div>
        <div class="ask-meta"><b>${askWho(r)}</b><span class="muted small">${UI.fmtDateTime(r.created_at)}</span></div>
        ${r.note ? `<p class="ask-note">💬 ${esc(r.note)}</p>` : ''}
        <p class="ask-preview muted small">${esc(askPreview(r))}</p>
      </a>`;
  }

  // 풀이 글: 마크다운 + 수식(KaTeX)
  const renderAnswer = (src) => UI.renderMd(UI.stripVerdict(src));

  async function askDetail(id) {
    let r = ask.rows.find((x) => x.id === id);
    if (!r) {
      $view.innerHTML = '<div class="empty">불러오는 중...</div>';
      const res = await Store.client.from('ask_questions').select('*').eq('id', id).maybeSingle();
      if (res.error || !res.data) { $view.innerHTML = '<div class="empty">질문을 찾을 수 없어요</div>'; return; }
      r = { ...res.data, images: Array.isArray(res.data.images) ? res.data.images : [] };
    }
    $title.innerHTML = `<a class="crumb" href="#ask">‹ 질문노트</a>${r.mode === 'check' ? '풀이 첨삭' : '풀이 요청'} · ${UI.fmtDateTime(r.created_at)}`;
    const group = (kind, label) => {
      const list = r.images.filter((im) => im.kind === kind);
      if (!list.length) return '';
      return `<div class="card-title">${label}</div>
        <div class="thumbs ask-big">${list.map((im, i) => `
          <button type="button" class="thumb" data-view="${esc(im.path)}" data-name="${esc(label)} ${i + 1}" title="크게 보기">
            <img data-file-id="${esc(im.path)}" alt="${esc(label)} ${i + 1}">
          </button>`).join('')}</div>`;
    };
    // AI가 학생 풀이 사진 위에 표시한 빨간 펜 첨삭 (학생 앱에 보이는 것과 같은 모양)
    const marks = r.mode === 'check' ? UI.askMarks(r.answer) : [];
    const works = r.images.filter((im) => im.kind === 'work');
    const markFigs = [...new Set(marks.map((m) => m.img))].sort((a, b) => a - b)
      .map((n) => works[n - 1] ? UI.markFigure(`data-file-id="${esc(works[n - 1].path)}"`, marks.filter((m) => m.img === n)) : '').join('');
    const cost = (r.input_tokens || 0) * ASK_PRICE_IN + (r.output_tokens || 0) * ASK_PRICE_OUT;
    $view.innerHTML = `
      <div class="ask-detail">
        <section class="card stack">
          <div class="row wrap" style="gap:6px">${askBadges(r)}</div>
          <div class="ask-meta"><b>${askWho(r)}</b><span class="muted small">${UI.fmtDateTime(r.created_at)}</span></div>
          ${r.note ? `<div class="feedback-box"><strong>학생 메모</strong>${nl2br(r.note)}</div>` : ''}
          ${group('problem', '문제 사진')}
          ${group('work', '학생 풀이 사진')}
          ${r.images.length ? '' : '<p class="muted small">사진이 저장되지 않은 질문이에요. (사진 보관 기능 이전에 들어온 질문)</p>'}
          <p class="muted small">사진을 누르면 크게 볼 수 있어요.</p>
          <p class="muted small">비용 약 $${cost.toFixed(3)} · 입력 ${(r.input_tokens || 0).toLocaleString()} / 출력 ${(r.output_tokens || 0).toLocaleString()} 토큰 · ${r.duration_ms ? Math.round(r.duration_ms / 1000) + '초' : ''}</p>
          <div class="row"><button class="btn btn-sm" id="askCopy">📋 답변 복사</button><button class="btn btn-sm btn-danger" id="askDelete">삭제</button></div>
        </section>
        <div class="stack" style="min-width:0">
          ${markFigs ? `<section class="card stack ask-marks"><div class="card-title">✏️ 학생에게 보이는 사진 위 첨삭 표시</div>${markFigs}</section>` : ''}
          <section class="card ask-answer ${r.mode === 'check' ? esc(r.verdict || '') : ''}">${renderAnswer(r.answer)}</section>
        </div>
      </div>`;
    UI.hydrateImages($view);
    document.getElementById('askCopy').onclick = async () => {
      UI.toast((await UI.copyText(UI.stripVerdict(r.answer))) ? '답변을 복사했어요.' : '복사에 실패했어요.', 'ok');
    };
    document.getElementById('askDelete').onclick = (e) => UI.busy(e.currentTarget, async () => {
      if (!confirm('이 질문과 사진을 삭제할까요? 되돌릴 수 없어요.')) return;
      await FileDB.remove(r.images.map((im) => im.path));
      const res = await Store.client.from('ask_questions').delete().eq('id', r.id);
      if (res.error) throw res.error;
      ask.rows = ask.rows.filter((x) => x.id !== r.id);
      UI.toast('삭제했어요.');
      location.hash = '#ask';
    });
  }

  /* ---------- 학부모 리포트: 설정 + 문구 만들기 (문장은 js/report-text.js) ---------- */
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
  const rep = {
    kind: lsGet('lms_report_kind') === 'monthly' ? 'monthly' : 'weekly',
    className: '',
    weekFrom: ReportText.lastWeek().from,
    month: ReportText.defaultMonth(),
    fb: true,
    honor: (lsGet('lms_report_honor') || '').replace('학부모님', ''),
    closing: lsGet('lms_report_closing') || '궁금하신 점은 언제든 연락 주세요. 감사합니다.',
    off: {},     // '학생id|항목id' → true 면 리포트에서 뺌
    weakOn: {},  // 학생id → 취약 부분 넣기 (없으면 취약 체크가 있을 때만 넣음)
    shuffle: {}, // 학생id → [다른 문구]를 누른 횟수
    ui: { closing: false, help: false }, // 위쪽 접는 칸 열림 상태 (다시 그려도 유지)
  };
  const period = () => (rep.kind === 'weekly'
    ? { from: rep.weekFrom, to: ReportText.addDays(rep.weekFrom, 6) }
    : ReportText.monthRange(rep.month));
  const md = (v) => `${Number(v.slice(5, 7))}/${Number(v.slice(8, 10))}`;
  const CHANNEL = { sms: '문자', copy: '복사', app: '앱', kakao: '카톡' };
  // 카카오 JavaScript SDK (config.js 의 KAKAO_JS_KEY 가 있을 때만 사용)
  function kakaoReady() {
    const key = (window.APP_CONFIG || {}).KAKAO_JS_KEY;
    if (!key || !window.Kakao) return null;
    try { if (!Kakao.isInitialized()) Kakao.init(key); return Kakao; }
    catch (e) { console.error(e); return null; }
  }
  const lastText = (l) => (l
    ? `최근 발송 ${UI.fmtDateTime(l.createdAt)} (${CHANNEL[l.channel] || l.channel}${l.channel === 'app' ? (l.readAt ? ' · 읽음 ✓' : ' · 안 읽음') : ''})`
    : '발송 기록 없음');
  const LEVEL = { weak: '취약', improving: '보완 중', resolved: '해결' };

  // 주간 리포트: 이 학생의 지난주 항목 + 넣을지 체크
  function weeklyPick(s) {
    const { from, to } = period();
    const it = ReportText.items(s, from, to);
    const on = (x) => !rep.off[s.id + '|' + x.id];
    const weakOn = rep.weakOn[s.id] ?? it.weak.length > 0;
    // 최근 4주 결시 (성적 미입력) 2번 이상이면 참석 독려 문단 — 체크를 끄면 뺌
    const absence = ReportText.absence(s, from, to, 4);
    const absentOn = !rep.off[s.id + '|absent'];
    return { it, weakOn, absence, absentOn, pick: { tests: it.tests.filter(on), hw: it.hw.filter(on), weak: it.weak.filter(on) } };
  }
  function pickBox(s) {
    const { it, weakOn, absence, absentOn } = weeklyPick(s);
    const box = (x, label) => `<label class="check pick"><input type="checkbox" data-pick="${s.id}|${x.id}" ${rep.off[s.id + '|' + x.id] ? '' : 'checked'}> ${label}</label>`;
    const HW = { done: '제출', late: '지각', missing: '미제출', pending: '진행 중' };
    return `
      <div class="rep-pick">
        <div><span class="pick-h">테스트</span>${it.tests.map((x) => box(x, `${esc(x.t.title)} <span class="muted">${hasScore(x.sc) ? x.sc.score + '점' : '미응시'}</span>`)).join('') || '<span class="muted small">지난주 테스트 없음</span>'}</div>
        <div><span class="pick-h">숙제</span>${it.hw.map((x) => box(x, `${esc(x.a.title)} <span class="${x.state === 'missing' ? 'text-danger' : 'muted'}">${UI.inClass(x.sub) ? '수업 확인' : HW[x.state]}</span>`)).join('') || '<span class="muted small">지난주 숙제 없음</span>'}</div>
        <div><span class="pick-h"><label class="check"><input type="checkbox" data-pick="${s.id}|weakOn" ${weakOn ? 'checked' : ''}> 취약</label></span>
          ${it.weak.map((x) => box(x, `${esc(x.unit.title)} <span class="badge lv-${x.w.level}">${LEVEL[x.w.level]}</span>`)).join('') || '<span class="muted small">체크한 취약 단원 없음</span>'}
          <a class="btn btn-sm" href="#weak/${s.id}" style="margin-left:auto">🔍 취약 체크</a></div>
        ${absence.often ? `<div><span class="pick-h">결시</span><label class="check pick"><input type="checkbox" data-pick="${s.id}|absent" ${absentOn ? 'checked' : ''}> 참석 독려 문구 <span class="text-danger">최근 4주 ${absence.total}번 중 ${absence.missed.length}번 결시 (${absence.missed.map((t) => md(t.date)).join(', ')})</span></label></div>` : ''}
      </div>`;
  }
  function buildReport(s) {
    const { from, to } = period();
    const opt = { academy: '안강엽T', honor: rep.honor, closing: rep.closing, fb: rep.fb, from, to, shuffle: rep.shuffle[s.id] || 0 };
    if (rep.kind === 'monthly') return ReportText.monthly(s, opt);
    const { pick, weakOn, absence, absentOn } = weeklyPick(s);
    return ReportText.weekly(s, { ...opt, pick, weakOn, absence, absentOn });
  }

  /* ---------- 취약 체크: 학생 한 명 ---------- */
  let weakClass = 'all';  // 학생 목록 반 필터
  let weakEdit = null;    // 편집 중인 과목 ('' = 새 과목)
  const weakSubj = {};    // 학생id → 보고 있는 과목
  function parseUnits(text) {
    const seen = new Set();
    return String(text || '').split(/\r?\n/).map((line) => {
      const m = line.trim().match(/^([^:：]+)(?:[:：](.*))?$/);
      if (!m) return null;
      const title = m[1].trim();
      const points = [...new Set((m[2] || '').split(/[,，、]/).map((x) => x.trim()).filter(Boolean))];
      if (!title || seen.has(title)) return null;
      seen.add(title);
      return { title, points };
    }).filter(Boolean);
  }
  function unitRow(s, u) {
    const w = Store.weakOf(s.id).find((x) => x.unitId === u.id);
    const lv = w?.level || '';
    const sel = w?.points || [];
    const pts = [...u.points, ...sel.filter((p) => !u.points.includes(p))];
    return `
      <div class="unit-row lv-${lv || 'none'}" data-unit="${u.id}">
        <div class="row between wrap">
          <b>${esc(u.title)}</b>
          <div class="seg">${[['', '없음'], ['weak', '취약'], ['improving', '보완 중'], ['resolved', '해결']]
            .map(([k, l]) => `<button type="button" data-lv="${k}" class="${lv === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        </div>
        <div class="pt-chips">${pts.map((p) => `<button type="button" class="pt ${sel.includes(p) ? 'on' : ''}" data-pt="${esc(p)}">${esc(p)}</button>`).join('')}<button type="button" class="pt add" data-pt-add>＋ 직접 입력</button></div>
        <textarea data-note rows="2" placeholder="무엇이 어떻게 약한지 구체적으로 적어 주세요 (리포트에 그대로 들어가요) · 예) 판별식 조건을 세울 때 등호 포함 여부를 자주 헷갈려요.">${esc(w?.note || '')}</textarea>
        ${w ? `<div class="muted small">체크 ${UI.fmtDateTime(w.updatedAt || w.createdAt)}</div>` : ''}
      </div>`;
  }
  function weakSummary(s) {
    const ws = Store.weakOf(s.id).map((w) => ({ w, u: Store.get('units', w.unitId) })).filter((x) => x.u && x.w.level !== 'resolved');
    return ws.length
      ? ws.map(({ w, u }) => `<span class="badge lv-${w.level}">${esc(u.subject)} · ${esc(u.title)}${w.points.length ? ' (' + esc(w.points.join(', ')) + ')' : ''}</span>`).join(' ')
      : '<span class="muted small">지금 취약으로 체크한 단원이 없어요</span>';
  }
  function weakStudent(id) {
    const s = Store.get('students', id);
    if (!s) { location.hash = '#weak'; return; }
    $title.innerHTML = `<a class="crumb" href="#weak">‹ 취약 체크</a>${esc(s.name)} 취약 체크`;
    const all = Store.subjects();
    const used = Store.weakOf(s.id).map((w) => Store.get('units', w.unitId)?.subject).filter(Boolean);
    const tabs = [...new Set([...Store.subjectsOfStudent(s), ...used])].filter((x) => all.includes(x));
    let cur = weakSubj[s.id];
    if (!cur || !all.includes(cur)) cur = tabs[0] || all[0] || '';
    const chip = (k) => `<button class="chip ${cur === k ? 'active' : ''}" data-subj="${esc(k)}">${esc(k)}</button>`;
    const others = all.filter((x) => !tabs.includes(x));
    // 참고용: 최근 테스트 3개
    const recent = Store.where('tests', (t) => s.classNames.includes(t.className) && hasScore(Store.scoreOf(t.id, s.id)))
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
    // 시험 범위: #weak/<학생>/<테스트> 로 들어오면 그 테스트, 아니면 범위가 있는 가장 최근 테스트
    const rangeTests = Store.where('tests', (t) => s.classNames.includes(t.className) && t.unitIds.length)
      .sort((a, b) => b.date.localeCompare(a.date));
    const askedT = Store.get('tests', location.hash.slice(1).split('/')[2]);
    const rt = askedT && askedT.unitIds.length ? askedT : rangeTests[0] || null;
    const rangeUnits = rt ? Store.testUnits(rt) : [];
    const rangeIds = new Set(rangeUnits.map((u) => u.id));
    const restUnits = Store.unitsOf(cur).filter((u) => !rangeIds.has(u.id));
    const rtScore = rt && Store.scoreOf(rt.id, s.id);
    const rangeSection = rt ? `
      <section class="card stack range-card">
        <div class="row between wrap">
          <b>📝 시험 범위 · ${esc(rt.title)} <span class="muted small" style="font-weight:500">${UI.fmtDate(rt.date)}${hasScore(rtScore) ? ` · ${rtScore.score}/${rt.maxScore}점` : ' · 미응시'}${rtScore?.feedback ? ` · ${esc(rtScore.feedback)}` : ''}</span></b>
          ${rangeTests.length > 1 || (askedT && !askedT.unitIds.length) ? `<select class="ask-select" id="rangeTest">${rangeTests.map((t) => `<option value="${t.id}" ${t.id === rt.id ? 'selected' : ''}>${esc(t.title)} (${UI.fmtDate(t.date)})</option>`).join('')}</select>` : ''}
        </div>
        <p class="muted small" style="margin:0">이번 시험에 나온 단원이에요. 답안을 보면서 약한 단원을 먼저 체크하세요.</p>
        <div class="unit-list">${rangeUnits.map((u) => unitRow(s, u)).join('')}</div>
      </section>` : '';
    const noRangeHint = askedT && !askedT.unitIds.length
      ? `<p class="small" style="color:var(--warn)">⚠️ '${esc(askedT.title)}'에는 시험 범위가 아직 없어요. <a href="#scores/${askedT.id}" style="color:var(--primary);font-weight:700">성적 입력 화면</a>에서 [범위 지정]을 누르면 이 화면 맨 위에 범위 단원이 나와요.</p>` : '';

    $view.innerHTML = `
      <section class="card stack">
        <div class="row between wrap"><b>${esc(s.name)} <span class="muted small" style="font-weight:500">${esc(Store.classLabel(s))}</span></b>
          <a class="btn btn-sm" href="#reports">📨 학부모 리포트로</a></div>
        <div id="weakSum">${weakSummary(s)}</div>
        ${recent.length ? `<div class="small muted">최근 테스트 · ${recent.map((t) => {
          const sc = Store.scoreOf(t.id, s.id); const st = Store.testStats(t.id);
          return `<a href="#scores/${t.id}" class="title-link">${esc(t.title)}</a> ${sc.score}/${t.maxScore}${st.avg !== null ? ` (평균 ${st.avg})` : ''}${sc.feedback ? ` – ${esc(sc.feedback)}` : ''}`;
        }).join(' · ')}</div>` : ''}
      </section>
      ${!all.length ? `<div class="empty">아직 과목·단원이 없어요. <a href="#weak" style="color:var(--primary);font-weight:700">취약 체크</a> 화면에서 과목을 먼저 추가하세요.</div>` : `
      <div id="unitList" class="stack">
      ${noRangeHint}
      ${rangeSection}
      <div class="row between wrap">
        <div class="filter-bar">${tabs.map(chip).join('')}${tabs.includes(cur) ? '' : chip(cur)}</div>
        ${others.length ? `<select class="ask-select" id="otherSubj"><option value="">다른 과목 보기…</option>${others.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}
      </div>
      ${tabs.length ? '' : '<p class="muted small">이 학생의 반에 연결된 과목이 없어요. <a href="#weak" style="color:var(--primary)">취약 체크</a> 화면의 「반별 지금 배우는 과목」에서 연결하면 바로 이 과목이 열려요.</p>'}
      <p class="muted small">💡 단원마다 [취약 / 보완 중 / 해결]을 고르고, 약한 세부 유형을 눌러 표시하세요. 적은 내용은 바로 저장되고 주간 리포트의 「현재 취약 부분」에 상담 문장으로 들어가요. '해결'로 바꾸면 다음 리포트에 "좋아졌다"는 칭찬으로 한 번 들어가요.</p>
      <div class="unit-list">${restUnits.map((u) => unitRow(s, u)).join('') || `<div class="empty">${rangeUnits.length ? '이 과목의 나머지 단원이 없어요' : '이 과목에 단원이 없어요'}</div>`}</div>
      </div>`}`;

    $view.querySelectorAll('[data-subj]').forEach((b) => b.onclick = () => { weakSubj[s.id] = b.dataset.subj; render(); });
    const rtSel = document.getElementById('rangeTest');
    if (rtSel) rtSel.onchange = () => { location.hash = `#weak/${s.id}/${rtSel.value}`; };
    const other = document.getElementById('otherSubj');
    if (other) other.onchange = () => { if (other.value) { weakSubj[s.id] = other.value; render(); } };
    const list = document.getElementById('unitList');
    if (!list) return;

    const save = async (row, patch) => {
      const uid = row.dataset.unit;
      const w = Store.weakOf(s.id).find((x) => x.unitId === uid);
      const level = patch.level !== undefined ? patch.level : (w?.level || 'weak');
      if (!level && w && (w.note || w.points.length) && !confirm('이 단원의 취약 체크와 메모를 지울까요?')) return;
      row.classList.add('saving');
      try {
        await Store.saveWeak(s.id, uid, { level, points: patch.points ?? w?.points ?? [], note: patch.note ?? w?.note ?? '' });
      } catch (e) {
        console.error(e); UI.toast(UI.errMsg(e), 'error');
      }
      const u = Store.get('units', uid);
      row.outerHTML = unitRow(s, u);
      document.getElementById('weakSum').innerHTML = weakSummary(s);
    };
    list.addEventListener('click', (e) => {
      const row = e.target.closest('.unit-row');
      if (!row) return;
      const w = Store.weakOf(s.id).find((x) => x.unitId === row.dataset.unit);
      const lvBtn = e.target.closest('[data-lv]');
      if (lvBtn) return save(row, { level: lvBtn.dataset.lv });
      const pt = e.target.closest('[data-pt]');
      if (pt) {
        const cur = w?.points || [];
        const p = pt.dataset.pt;
        return save(row, { points: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] });
      }
      if (e.target.closest('[data-pt-add]')) {
        const p = (prompt('약한 세부 유형을 적어 주세요 (이 학생에게만 추가돼요)\n예) 근과 계수의 관계 활용, 그래프 해석') || '').trim();
        if (p) save(row, { points: [...new Set([...(w?.points || []), p])] });
      }
    });
    list.addEventListener('change', (e) => {
      if (!e.target.matches('[data-note]')) return;
      const row = e.target.closest('.unit-row');
      const w = Store.weakOf(s.id).find((x) => x.unitId === row.dataset.unit);
      const note = e.target.value.trim();
      if (!w && !note) return;
      save(row, { note });
    });
  }

  // 2022 개정 교육과정 기본 단원 (학원 교재에 맞게 고쳐 쓰는 출발점)
  const UNIT_PRESETS = {
    '공통수학1': `다항식의 연산: 다항식의 덧셈과 뺄셈, 곱셈 공식, 다항식의 나눗셈, 조립제법
나머지정리: 항등식과 미정계수, 나머지정리, 인수정리
인수분해: 인수분해 공식, 복잡한 식의 인수분해, 인수정리를 이용한 인수분해
복소수: 복소수의 연산, 켤레복소수, i의 거듭제곱, 음수의 제곱근
이차방정식: 근의 공식, 판별식, 근과 계수의 관계, 이차방정식 만들기
이차방정식과 이차함수: 그래프와 x축의 위치 관계, 이차함수와 직선의 위치 관계, 이차함수의 최대·최소
여러 가지 방정식: 삼차·사차방정식, 삼차방정식의 근과 계수의 관계, 연립이차방정식
여러 가지 부등식: 연립일차부등식, 절댓값이 있는 부등식, 이차부등식, 연립이차부등식
경우의 수: 합의 법칙과 곱의 법칙, 경우의 수 세기
순열과 조합: 순열, 조합, 순열과 조합의 활용
행렬: 행렬의 뜻, 행렬의 덧셈·뺄셈·실수배, 행렬의 곱셈`,
    '공통수학2': `평면좌표: 두 점 사이의 거리, 선분의 내분점, 삼각형의 무게중심
직선의 방정식: 직선의 방정식, 두 직선의 평행과 수직, 점과 직선 사이의 거리
원의 방정식: 원의 방정식, 원과 직선의 위치 관계, 원의 접선의 방정식
도형의 이동: 평행이동, 대칭이동
집합: 집합의 뜻과 포함 관계, 집합의 연산, 집합의 원소의 개수
명제: 명제와 조건, 필요조건과 충분조건, 대우와 귀류법, 절대부등식
함수: 함수의 뜻과 그래프, 합성함수, 역함수
유리함수와 무리함수: 유리식, 유리함수의 그래프, 무리식, 무리함수의 그래프`,
    '대수': `지수와 로그: 거듭제곱근, 지수의 확장, 로그의 뜻과 성질, 상용로그
지수함수와 로그함수: 지수함수의 그래프, 로그함수의 그래프, 지수방정식·부등식, 로그방정식·부등식
삼각함수: 일반각과 호도법, 삼각함수의 뜻, 삼각함수의 그래프, 삼각방정식·부등식
사인법칙과 코사인법칙: 사인법칙, 코사인법칙, 삼각형의 넓이
등차수열과 등비수열: 등차수열, 등비수열, 수열의 합
수열의 합: 합의 기호 Σ, 여러 가지 수열의 합
수학적 귀납법: 수열의 귀납적 정의, 수학적 귀납법`,
    '미적분I': `함수의 극한: 함수의 수렴과 발산, 극한의 성질, 미정계수의 결정
함수의 연속: 연속의 뜻, 연속함수의 성질, 사잇값 정리
미분계수와 도함수: 미분계수, 미분가능성과 연속성, 도함수
도함수의 활용: 접선의 방정식, 평균값 정리, 증가·감소와 극대·극소, 그래프 그리기, 방정식·부등식에의 활용, 속도와 가속도
부정적분: 부정적분의 뜻, 부정적분의 계산
정적분: 정적분의 뜻과 성질, 정적분으로 정의된 함수
정적분의 활용: 넓이, 속도와 거리`,
    '확률과 통계': `여러 가지 순열: 원순열, 중복순열, 같은 것이 있는 순열
중복조합과 이항정리: 중복조합, 이항정리
확률의 뜻과 활용: 확률의 뜻, 확률의 덧셈정리, 여사건의 확률
조건부확률: 조건부확률, 사건의 독립과 종속, 독립시행
확률분포: 이산확률변수, 이항분포, 정규분포
통계적 추정: 모집단과 표본, 모평균의 추정`,
  };

  /* ---------- 학생 수정 화면: 반별 성적 추이 ---------- */
  function scoreSection(s) {
    // 지금 듣는 반 + 예전에 들었던 반(점수가 남아 있는 반)
    const scoredClasses = Store.where('scores', (x) => x.studentId === s.id && hasScore(x))
      .map((x) => Store.get('tests', x.testId)?.className).filter(Boolean);
    const classes = [...new Set([...s.classNames, ...scoredClasses])];
    const blocks = classes.map((c) => {
      const rows = Store.where('tests', (t) => t.className === c).sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({ t, s: Store.scoreOf(t.id, s.id), st: Store.testStats(t.id) }));
      if (!rows.length) return '';
      const graded = rows.filter((r) => hasScore(r.s));
      const pcts = graded.map((r) => (r.s.score / r.t.maxScore) * 100);
      const avgPct = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
      return `
        <div class="stack" style="gap:8px">
          <div class="row between wrap">
            <b>${esc(c)}${s.classNames.includes(c) ? '' : ' <span class="badge">지금은 안 듣는 반</span>'}</b>
            <span class="muted small">응시 ${graded.length} / ${rows.length}회${avgPct !== null ? ` · 평균 ${avgPct}점 (100점 환산)` : ''}</span>
          </div>
          ${graded.length ? `<div class="chart">${UI.scoreChart(graded)}</div>
          <div class="legend"><span><i style="background:#4353e8"></i>${esc(s.name)} 점수</span><span><i style="background:#b8bdc9"></i>반 평균</span></div>` : ''}
          <div class="table-wrap"><table>
            <thead><tr><th>시험일</th><th>테스트</th><th>점수</th><th>반 평균</th><th>피드백</th><th>취약 파트 <span class="muted" style="font-weight:500" title="시험 범위 단원 중 지금 취약 체크된 것">(범위 중)</span></th></tr></thead>
            <tbody>${rows.slice().reverse().map(({ t, s: sc, st }) => `<tr>
              <td class="muted">${UI.fmtDate(t.date)}</td>
              <td><a class="title-link" href="#scores/${t.id}">${esc(t.title)}</a>${t.unitIds.length ? `<div class="muted small">범위 · ${esc(Store.testUnits(t).map((u) => u.title).join(", "))}</div>` : ""}</td>
              <td>${hasScore(sc) ? `<b>${sc.score}</b> <span class="muted small">/ ${t.maxScore}</span>` : '<span class="muted">-</span>'}</td>
              <td class="muted">${st.avg ?? '-'}</td>
              <td class="small ellipsis" style="max-width:280px">${esc(sc?.feedback || '')}</td>
              <td class="small">${t.unitIds.length ? (UI.weakBadges(Store.weakInTest(t, s.id)) || `<a class="muted" href="#weak/${s.id}/${t.id}">체크 없음</a>`) : `<span class="muted">-</span>`}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>`;
    }).filter(Boolean);
    return `
      <section class="card stack" style="max-width:960px" id="scoreBox">
        <div class="card-title">📊 성적 추이 <span class="muted small" style="font-weight:500">반별로 따로 보여요 · 테스트 이름을 누르면 성적 입력 화면으로 가요</span></div>
        ${blocks.join('<hr style="border:0;border-top:1px solid var(--line);margin:6px 0">') || '<p class="muted small">아직 테스트 기록이 없어요.</p>'}
      </section>`;
  }

  /* ---------- 학생 정보 수정 ---------- */
  function studentEdit(id) {
    const s = Store.get('students', id);
    if (!s) { location.hash = '#students'; return; }
    $title.innerHTML = `<a class="crumb" href="#students">‹ 학생 관리</a>${esc(s.name)} 정보 수정`;
    $view.innerHTML = `
      <form class="card stack" id="stuEdit" style="max-width:720px">
        <div class="form-grid">
          <label class="field"><span>이름</span><input type="text" name="name" required value="${esc(s.name)}"></label>
          <label class="field"><span>학교</span><input type="text" name="school" value="${esc(s.school)}"></label>
          <label class="field"><span>로그인 아이디</span><input type="text" value="${esc(s.loginId)}" disabled></label>
          <label class="field"><span>학부모 연락처</span><input type="tel" name="parentPhone" inputmode="tel" placeholder="010-1234-5678" value="${esc(UI.fmtPhone(s.parentPhone))}"></label>
          ${classPicker(s.classNames)}
        </div>
        <p class="muted small">반에서 빼도 그 반에서 받은 점수는 지워지지 않아요. 다시 넣으면 그대로 보여요. 학생이 한 명도 없는 반은 반 목록에서 사라져요.</p>
        <div class="form-actions"><a class="btn" href="#weak/${s.id}" style="margin-right:auto">🔍 취약 체크</a><a class="btn" href="#students">취소</a><button class="btn btn-primary">저장</button></div>
      </form>
      ${scoreSection(s)}
      ${parentSection(s)}`;
    if (/\/scores$/.test(location.hash)) setTimeout(() => document.getElementById('scoreBox')?.scrollIntoView({ block: 'start' }), 0);
    onSubmit(document.getElementById('stuEdit'), async (f) => {
      const classNames = readClasses(f);
      await Store.update('students', s.id, {
        name: f.name.value.trim(), school: f.school.value.trim(), className: classNames[0], classNames,
        parentPhone: UI.phoneDigits(f.parentPhone.value),
      });
      UI.toast('저장했습니다.');
      history.back();
    }, '저장 중...');
    bindParentSection(s);
  }

  /* ---------- 학생 수정 화면: 학부모 앱 계정 ---------- */
  let justCreated = null; // 방금 만든 학부모 계정 (안내 문구에 비밀번호를 넣기 위해 화면에만 잠깐 보관)
  // 기본 비밀번호 = 학부모 연락처 뒤 8자리. 다른 비밀번호로 만들거나 바꾼 계정은 이 브라우저에 표시해 둠
  const defaultParentPw = (s) => UI.phoneDigits(s.parentPhone).slice(-8);
  const PW_CUSTOM_KEY = 'lms_parent_pw_custom';
  const pwCustom = () => { try { return JSON.parse(localStorage.getItem(PW_CUSTOM_KEY)) || {}; } catch (e) { return {}; } };
  const markPw = (parentId, s, pw) => {
    const m = pwCustom();
    if (pw === defaultParentPw(s)) delete m[parentId]; else m[parentId] = true;
    try { localStorage.setItem(PW_CUSTOM_KEY, JSON.stringify(m)); } catch (e) { /* 무시 */ }
  };
  const guidePw = (p, s) => {
    if (justCreated?.id === p.id) return justCreated.pw;
    const d = defaultParentPw(s);
    return !pwCustom()[p.id] && d.length >= 6 ? d : '';
  };
  const appUrl = () => new URL('student.html', location.href).href.replace(/student\.html$/, '');
  function parentGuide(s, loginId, pw) {
    return [
      `[${Store.settings().academyName}] ${s.name} 학생 학부모님 앱 안내`,
      '',
      `아래 주소에서 [학부모] 탭을 눌러 로그인하시면 숙제 제출 현황, 성적, 학습 리포트를 보실 수 있습니다.`,
      `주소: ${appUrl()}`,
      `아이디: ${loginId}`,
      `비밀번호: ${pw || '(따로 안내드린 비밀번호)'}`,
      '',
      '로그인 화면의 [바로가기 아이콘 만들기]를 누르면 휴대폰 홈 화면에 앱 아이콘이 생깁니다.',
    ].join('\n');
  }
  function parentSection(s) {
    const linked = Store.parentsOf(s.id);
    const taken = (id) => Store.all('parents').some((p) => p.loginId === id);
    let suggestId = `${s.loginId}_p`;
    for (let n = 2; taken(suggestId); n += 1) suggestId = `${s.loginId}_p${n}`;
    const suggestPw = UI.phoneDigits(s.parentPhone).slice(-8);
    return `
      <section class="card stack" style="max-width:720px" id="parentBox">
        <div class="card-title">👪 학부모 앱 계정 <span class="muted small" style="font-weight:500">학부모님은 숙제 제출 여부·성적·리포트만 볼 수 있어요</span></div>
        ${linked.length ? `<div class="stack">${linked.map((p) => {
          const kids = Store.childrenOf(p.id).filter((k) => k.id !== s.id).map((k) => k.name);
          const guide = parentGuide(s, p.loginId, guidePw(p, s));
          return `
          <div class="sub-card" style="border:1px solid var(--line);border-radius:12px;padding:12px">
            <div class="row between wrap">
              <span><b>${esc(p.loginId)}</b> ${p.name ? `<span class="muted small">${esc(p.name)}</span>` : ''}${kids.length ? ` <span class="badge">형제: ${esc(kids.join(', '))}</span>` : ''}</span>
              <span class="row wrap">
                <button type="button" class="btn btn-sm" data-ppw="${p.id}">비밀번호 변경</button>
                <button type="button" class="btn btn-sm" data-unlink="${p.id}">연결 해제</button>
                <button type="button" class="btn btn-sm btn-danger" data-pdel="${p.id}">계정 삭제</button>
              </span>
            </div>
            <textarea class="report-text" rows="7" data-guide="${p.id}" style="margin-top:8px">${esc(guide)}</textarea>
            <div class="row" style="justify-content:flex-end;margin-top:6px">
              <button type="button" class="btn btn-sm" data-gcopy="${p.id}">📋 안내 문구 복사</button>
              ${s.parentPhone ? `<a class="btn btn-sm btn-primary" data-gsms="${p.id}" href="#">💬 문자로 보내기</a>` : ''}
            </div>
          </div>`;
        }).join('')}</div>` : '<p class="muted small">아직 학부모 계정이 없어요.</p>'}
        <details ${linked.length ? '' : 'open'}>
          <summary class="small" style="cursor:pointer;font-weight:700">＋ 새 학부모 계정 만들기</summary>
          <form id="parentForm" class="stack" style="margin-top:10px">
            <div class="form-grid">
              <label class="field"><span>학부모 아이디 (영문·숫자)</span><input type="text" name="loginId" required pattern="[A-Za-z0-9._\\-]{3,30}" title="영문, 숫자 3~30자" autocapitalize="off" value="${esc(suggestId)}"></label>
              <label class="field"><span>비밀번호 (6자 이상)</span><input type="text" name="password" required minlength="6" autocomplete="off" value="${esc(suggestPw)}" placeholder="예) 휴대폰 번호 뒤 8자리"></label>
              <label class="field span-2"><span>호칭 (선택)</span><input type="text" name="name" placeholder="예) 어머니, 아버지"></label>
            </div>
            <div class="form-actions"><button class="btn btn-primary">학부모 계정 만들기</button></div>
          </form>
        </details>
        <details>
          <summary class="small" style="cursor:pointer;font-weight:700">🔗 형제·자매의 학부모 계정에 연결하기</summary>
          <form id="linkForm" class="row wrap" style="margin-top:10px">
            <input type="text" name="loginId" required placeholder="이미 있는 학부모 아이디" autocapitalize="off" list="parentIds" style="flex:1;min-width:180px">
            <datalist id="parentIds">${Store.all('parents').filter((p) => !linked.includes(p)).map((p) => `<option value="${esc(p.loginId)}">`).join('')}</datalist>
            <button class="btn">연결</button>
          </form>
        </details>
      </section>`;
  }
  function bindParentSection(s) {
    const box = document.getElementById('parentBox');
    if (!box) return;
    const pName = (id) => Store.get('parents', id)?.loginId || '';
    onSubmit(document.getElementById('parentForm'), async (f) => {
      const loginId = f.loginId.value.trim().toLowerCase();
      await Store.createParent({ loginId, password: f.password.value, name: f.name.value.trim(), studentId: s.id });
      const p = Store.all('parents').find((x) => x.loginId === loginId);
      if (p) { justCreated = { id: p.id, pw: f.password.value }; markPw(p.id, s, f.password.value); }
      UI.toast('학부모 계정을 만들었어요. 안내 문구를 보내 주세요.');
    }, '만드는 중...');
    onSubmit(document.getElementById('linkForm'), async (f) => {
      await Store.linkParent(f.loginId.value, s.id);
      UI.toast('연결했어요.');
    }, '연결 중...');
    const btns = (sel, fn) => box.querySelectorAll(sel).forEach((b) => {
      b.onclick = () => UI.busy(b, async () => { if ((await fn(b)) !== false) render(); });
    });
    btns('[data-ppw]', async (b) => {
      const pw = prompt(`학부모 계정(${pName(b.dataset.ppw)})의 새 비밀번호 (6자 이상)`);
      if (pw === null) return false;
      if (pw.length < 6) { UI.toast('비밀번호는 6자 이상이어야 해요.', 'error'); return false; }
      await Store.setParentPassword(b.dataset.ppw, pw);
      justCreated = { id: b.dataset.ppw, pw };
      markPw(b.dataset.ppw, s, pw);
      UI.toast('비밀번호를 변경했어요.');
    });
    btns('[data-unlink]', async (b) => {
      if (!confirm(`학부모 계정(${pName(b.dataset.unlink)})과 ${s.name} 학생의 연결을 끊을까요?\n계정은 남아 있어요.`)) return false;
      await Store.unlinkParent(b.dataset.unlink, s.id);
      UI.toast('연결을 해제했어요.');
    });
    btns('[data-pdel]', async (b) => {
      if (!confirm(`학부모 계정(${pName(b.dataset.pdel)})을 삭제할까요?\n연결된 모든 자녀와의 연결도 사라지고 되돌릴 수 없어요.`)) return false;
      await Store.deleteParent(b.dataset.pdel);
      UI.toast('삭제했어요.');
    });
    const guideOf = (id) => box.querySelector(`[data-guide="${id}"]`).value;
    box.querySelectorAll('[data-gcopy]').forEach((b) => b.onclick = async () => {
      const ok = await UI.copyText(guideOf(b.dataset.gcopy));
      UI.toast(ok ? '복사했어요. 카카오톡 등에 붙여넣으세요.' : '복사에 실패했어요.', ok ? 'ok' : 'error');
    });
    box.querySelectorAll('[data-gsms]').forEach((a) => a.onclick = () => { a.href = UI.smsHref(s.parentPhone, guideOf(a.dataset.gsms)); });
  }

  function statusBadge(s, a) {
    const late = a && UI.isLate(a.dueDate, s.submittedAt) ? ' <span class="badge badge-warn">지각</span>' : '';
    if (UI.inClass(s)) return '<span class="badge badge-success">수업 확인</span>';
    return (s.status === 'checked' ? '<span class="badge badge-success">확인완료</span>' : '<span class="badge badge-danger">확인 대기</span>') + late;
  }

  /* ---------- 숙제 상세: 학생별 제출물 확인 + 피드백 ---------- */
  let hwFilter = 'all';
  let hwClass = 'all'; // 숙제 관리 목록의 반 필터

  /* ---------- 풀이영상 초안 (video-tool/tool.py 의 draft_link 와 짝) ---------- */
  function readVidDraft(param) {
    if (!param?.startsWith('draft=')) return null;
    try {
      const bin = atob(param.slice(6).replace(/-/g, '+').replace(/_/g, '/'));
      const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
      return { name: String(d.name || '새 영상'), source: String(d.source || '') };
    } catch (e) {
      UI.toast('자동으로 찾은 번호를 읽지 못했어요. 초안 파일을 다시 열어 주세요.', 'error');
      return null;
    }
  }

  /* ---------- 풀이영상 도우미 상태 ---------- */
  let vidClass = 'all';    // 풀이영상 목록의 반 필터
  let vidBusy = false;     // 시간표를 쓰는 중 / 도우미 영상을 띄운 중 → 실시간 자동 새로고침으로 날아가지 않게
  let keyHandler = null;   // 시간 찍기 S 단축키
  // YouTube IFrame API (도우미에서 현재 재생 시간을 읽는 데 필요)
  function loadYT() {
    if (window.YT?.Player) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(); };
      UI.loadScript('https://www.youtube.com/iframe_api').catch(() => reject(new Error('유튜브 플레이어를 불러오지 못했어요. 인터넷 연결을 확인해주세요.')));
    });
  }
  function homeworkDetail(id) {
    const a = Store.get('assignments', id);
    if (!a) { location.hash = '#homework'; return; }
    $title.innerHTML = `<a class="crumb" href="#homework">‹ 숙제 관리</a>${esc(a.title)}`;

    const rows = Store.studentsFor(a.className).map((st) => ({ st, sub: Store.submissionOf(a.id, st.id) }));
    const counts = {
      all: rows.length,
      pending: rows.filter((r) => r.sub?.status === 'submitted').length,
      checked: rows.filter((r) => r.sub?.status === 'checked').length,
      none: rows.filter((r) => !r.sub).length,
    };
    const filtered = rows.filter((r) => hwFilter === 'all'
      || (hwFilter === 'pending' && r.sub?.status === 'submitted')
      || (hwFilter === 'checked' && r.sub?.status === 'checked')
      || (hwFilter === 'none' && !r.sub));
    const chip = (k, label) => `<button class="chip ${hwFilter === k ? 'active' : ''}" data-filter="${k}">${label} ${counts[k]}</button>`;
    const totalFiles = rows.reduce((n, r) => n + (r.sub?.files?.length || 0), 0);

    $view.innerHTML = `
      <section class="card">
        <div class="row wrap" style="gap:12px">
          <span class="badge">${esc(a.className)}</span>
          <span>마감 <b>${UI.fmtDate(a.dueDate)}</b></span>
          ${UI.isOverdue(a.dueDate) ? '<span class="badge">마감됨</span>' : `<span class="badge badge-warn">${UI.dday(a.dueDate)}</span>`}
        </div>
        ${a.description ? `<p class="muted" style="margin-top:10px">${nl2br(a.description)}</p>` : ''}
      </section>
      <div class="row between wrap">
        <div class="filter-bar">${chip('all', '전체')}${chip('pending', '확인 대기')}${chip('checked', '확인완료')}${chip('none', '미제출')}</div>
        ${totalFiles ? `<button class="btn btn-sm" id="zipAll">📥 제출물 전체 다운로드 (ZIP · ${totalFiles}개)</button>` : ''}
      </div>
      <div class="sub-grid">
        ${filtered.map(({ st, sub }) => sub && UI.inClass(sub) ? `
          <div class="card sub-card">
            <div class="row between"><span class="who">${esc(st.name)}</span>${statusBadge(sub, a)}</div>
            <p class="muted small">📋 수업 시간에 확인했어요 (사진 없음) · 리포트에는 '해 옴'으로 들어가요.</p>
            <textarea placeholder="피드백 입력 (학생 앱에 표시됩니다)" data-fb="${sub.id}">${esc(sub.feedback || '')}</textarea>
            <div class="row" style="justify-content:flex-end">
              <button class="btn btn-sm" data-unclass="${sub.id}">체크 취소</button>
              <button class="btn btn-sm btn-primary" data-check="${sub.id}">피드백 저장</button>
            </div>
          </div>` : sub ? `
          <div class="card sub-card">
            <div class="row between"><span class="who">${esc(st.name)}</span>${statusBadge(sub, a)}</div>
            <div class="row between">
              <span class="muted small">${UI.fmtDateTime(sub.submittedAt)} 제출 · 파일 ${sub.files?.length || 0}개</span>
              ${sub.files?.length ? `<button class="btn btn-sm" data-zip="${sub.id}">📥 ${sub.files.length > 1 ? '전체 받기' : '받기'}</button>` : ''}
            </div>
            <div>${UI.fileList(sub.files)}</div>
            ${sub.note ? `<p class="small" style="background:var(--surface-2);padding:8px 10px;border-radius:8px">💬 ${esc(sub.note)}</p>` : ''}
            <textarea placeholder="피드백 입력 (학생 앱에 표시됩니다)" data-fb="${sub.id}">${esc(sub.feedback || '')}</textarea>
            <div class="row" style="justify-content:flex-end">
              ${sub.status === 'checked' ? `<button class="btn btn-sm" data-uncheck="${sub.id}">확인 취소</button>` : ''}
              <button class="btn btn-sm btn-primary" data-check="${sub.id}">${sub.status === 'checked' ? '피드백 수정' : '✓ 확인 완료'}</button>
            </div>
          </div>` : `
          <div class="card sub-card none">
            <div class="row between"><span class="who">${esc(st.name)}</span><span class="badge">미제출</span></div>
            <p class="muted small">${esc(st.school)} · 아직 제출하지 않았습니다.</p>
            <div class="row" style="justify-content:flex-end">
              <button class="btn btn-sm" data-inclass="${st.id}" title="사진은 없지만 수업 시간에 숙제를 확인했을 때">✓ 수업 시간에 확인 (해 옴)</button>
            </div>
          </div>`).join('') || '<div class="empty">해당하는 학생이 없습니다</div>'}
      </div>`;

    $view.querySelectorAll('[data-filter]').forEach((b) => b.onclick = () => { hwFilter = b.dataset.filter; render(); });

    // 학생 한 명의 제출 파일 받기 (1개면 그대로, 여러 개면 ZIP)
    $view.querySelectorAll('[data-zip]').forEach((b) => b.onclick = () => {
      const sub = Store.get('submissions', b.dataset.zip);
      const name = studentName(sub.studentId);
      if (sub.files.length === 1) return UI.download(sub.files[0].fileId, UI.zipEntries(name, sub.files)[0].path);
      UI.busy(b, () => UI.downloadZip(`${a.title}_${name}`, UI.zipEntries(name, sub.files),
        (d, n) => { b.textContent = `압축 중 ${d}/${n}`; }), '준비 중...');
    });
    // 숙제 전체 제출물 ZIP (학생별 폴더)
    const zipAll = document.getElementById('zipAll');
    if (zipAll) zipAll.onclick = () => {
      const dup = (n) => rows.filter((r) => r.st.name === n).length > 1; // 동명이인은 아이디를 붙여 구분
      const entries = rows.filter((r) => r.sub?.files?.length).flatMap((r) => {
        const label = dup(r.st.name) ? `${r.st.name}_${r.st.loginId}` : r.st.name;
        return UI.zipEntries(label, r.sub.files, label);
      });
      UI.busy(zipAll, () => UI.downloadZip(`${a.title}_제출물_${UI.todayStr()}`, entries,
        (d, n) => { zipAll.textContent = `압축 중 ${d}/${n}`; }), '준비 중...');
    };
    onClick('[data-check]', async (b) => {
      const fb = $view.querySelector(`[data-fb="${b.dataset.check}"]`).value.trim();
      await Store.update('submissions', b.dataset.check, { status: 'checked', feedback: fb, checkedAt: Store.nowISO() });
      UI.toast('확인 완료! 학생에게 피드백이 전달됩니다.');
    });
    onClick('[data-uncheck]', async (b) => {
      await Store.update('submissions', b.dataset.uncheck, { status: 'submitted' });
    });
    // 사진 없이 '해 옴' 체크: 파일 없는 확인완료 제출로 기록.
    // 수업은 보통 마감 뒤라 지각으로 잡히지 않도록 제출 시각은 마감일 안으로 맞춤
    onClick('[data-inclass]', async (b) => {
      const now = new Date();
      const dueEnd = new Date(`${a.dueDate}T23:59:00`);
      const at = (now < dueEnd ? now : dueEnd).toISOString();
      await Store.insert('submissions', {
        assignmentId: a.id, studentId: b.dataset.inclass, files: [], note: '',
        status: 'checked', feedback: '', submittedAt: at, checkedAt: Store.nowISO(),
      });
      UI.toast(`${studentName(b.dataset.inclass)} 학생을 '해 옴'으로 체크했어요.`);
    });
    onClick('[data-unclass]', async (b) => {
      await Store.remove('submissions', b.dataset.unclass);
      UI.toast('체크를 취소했어요. (미제출로 돌아감)');
    });
  }

  /* ---------- 성적 + 피드백 입력 ---------- */
  let scoreClass = 'all'; // 성적 관리 목록의 반 필터
  /* ---------- 성적 입력 화면: 시험 범위 단원 ---------- */
  // 점수 입력 중일 수 있으므로 이 칸만 다시 그림 (화면 전체를 다시 그리지 않음)
  function bindRange(t) {
    const box = document.getElementById('rangeBox');
    if (!box) return;
    const all = Store.subjects();
    let editing = false;
    let sel = new Set(t.unitIds);
    let subj = Store.testUnits(t)[0]?.subject || Store.subjectOf(t.className) || all[0] || '';

    const chips = (units) => units.map((u) => `<span class="badge badge-primary">${esc(u.title)}</span>`).join(' ');
    const draw = () => {
      const cur = Store.testUnits(t);
      if (!all.length) {
        box.innerHTML = `<div class="small"><b>📝 시험 범위</b> <span class="muted">· 먼저 <a href="#weak" style="color:var(--primary);font-weight:700">🔍 취약 체크</a>에서 과목·단원을 등록하면 테스트마다 시험 범위를 지정할 수 있어요.</span></div>`;
        return;
      }
      if (!editing) {
        box.innerHTML = `
          <div class="row between wrap">
            <div class="row wrap" style="gap:6px"><b>📝 시험 범위</b>${cur.length ? chips(cur) : '<span class="muted small">아직 지정하지 않았어요</span>'}</div>
            <button type="button" class="btn btn-sm${cur.length ? '' : ' btn-primary'}" data-range-edit>${cur.length ? '범위 수정' : '범위 지정'}</button>
          </div>
          ${cur.length ? '<p class="muted small" style="margin:0">학생 이름 아래 [🔍 취약 체크]를 누르면 이 범위 단원이 맨 위에 나와요. 주간·월간 리포트에도 시험 범위가 함께 적혀요.</p>' : ''}`;
        box.querySelector('[data-range-edit]').onclick = () => { editing = true; sel = new Set(t.unitIds); draw(); };
        return;
      }
      const units = Store.unitsOf(subj);
      const picked = Store.all('units').filter((u) => sel.has(u.id));
      box.innerHTML = `
        <div class="row between wrap">
          <b>📝 시험 범위 지정</b>
          <select class="ask-select" data-range-subj>${all.map((x) => `<option ${x === subj ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        </div>
        <div class="row wrap" style="gap:6px 16px">${units.map((u) => `
          <label class="check"><input type="checkbox" value="${u.id}" ${sel.has(u.id) ? 'checked' : ''}> ${esc(u.title)}</label>`).join('') || '<span class="muted small">이 과목에 단원이 없어요</span>'}</div>
        <div class="row between wrap">
          <span class="small muted">고른 단원 ${picked.length}개${picked.some((u) => u.subject !== subj) ? ' (다른 과목 포함)' : ''}</span>
          <span class="row"><button type="button" class="btn btn-sm" data-range-cancel>취소</button><button type="button" class="btn btn-sm btn-primary" data-range-save>범위 저장</button></span>
        </div>`;
      box.querySelector('[data-range-subj]').onchange = (e) => { subj = e.target.value; draw(); };
      box.querySelectorAll('input[type=checkbox]').forEach((cb) => cb.onchange = () => {
        if (cb.checked) sel.add(cb.value); else sel.delete(cb.value);
        draw();
      });
      box.querySelector('[data-range-cancel]').onclick = () => { editing = false; draw(); };
      const save = box.querySelector('[data-range-save]');
      save.onclick = () => UI.busy(save, async () => {
        // 단원 순서대로 저장
        const ids = Store.all('units').filter((u) => sel.has(u.id))
          .sort((a, b) => a.subject.localeCompare(b.subject) || a.seq - b.seq).map((u) => u.id);
        await Store.update('tests', t.id, { unitIds: ids });
        t = Store.get('tests', t.id) || t;
        editing = false;
        UI.toast(ids.length ? `시험 범위 ${ids.length}개 단원을 저장했어요.` : '시험 범위를 비웠어요.');
        draw();
      }, '저장 중...');
    };
    draw();
  }

  function scoreEntry(id) {
    const t = Store.get('tests', id);
    if (!t) { location.hash = '#scores'; return; }
    $title.innerHTML = `<a class="crumb" href="#scores">‹ 성적 관리</a>${esc(t.title)}`;
    const students = Store.studentsFor(t.className);
    const st = Store.testStats(t.id);

    $view.innerHTML = `
      <section class="card row between wrap">
        <div class="summary-row">
          <div><b>${esc(t.className)}</b><span>응시 반</span></div>
          <div><b>${UI.fmtDate(t.date)}</b><span>시험일</span></div>
          <div><b>${t.maxScore}</b><span>만점</span></div>
          <div><b>${st.avg ?? '-'}</b><span>평균</span></div>
          <div><b>${st.max ?? '-'} / ${st.min ?? '-'}</b><span>최고 / 최저</span></div>
        </div>
      </section>
      <section class="card stack" id="rangeBox"></section>
      <form id="scoreForm">
        <div class="table-wrap"><table>
          <thead><tr><th style="width:140px">학생</th><th style="width:120px">점수</th><th>피드백 (학생 앱에 표시)</th></tr></thead>
          <tbody>${students.map((s) => {
            const sc = Store.scoreOf(t.id, s.id);
            return `<tr>
              <td><b>${esc(s.name)}</b><div class="muted small">${esc(s.school)}</div><a class="small" style="color:var(--primary)" href="#weak/${s.id}/${t.id}" title="이 학생의 단원별 취약 부분 체크">🔍 취약 체크</a></td>
              <td><input type="number" class="score-input" name="score_${s.id}" min="0" max="${t.maxScore}" step="0.5" value="${hasScore(sc) ? sc.score : ''}" placeholder="-"></td>
              <td><textarea class="fb-input" name="fb_${s.id}" rows="1" placeholder="예) 계산 실수 주의! 서술형 풀이 좋아요">${esc(sc?.feedback || '')}</textarea></td>
            </tr>`;
          }).join('') || '<tr><td colspan="3" class="empty">이 반에 학생이 없습니다</td></tr>'}</tbody>
        </table></div>
        <div class="form-actions" style="margin-top:14px">
          <a class="btn" href="#scores">목록으로</a>
          <button class="btn btn-primary">💾 전체 저장</button>
        </div>
      </form>`;

    bindRange(t);

    // 저장하지 않은 점수가 있는데 취약 체크로 넘어가면 확인
    let dirty = false;
    const sf = document.getElementById('scoreForm');
    sf.addEventListener('input', () => { dirty = true; });
    sf.querySelectorAll('a[href^="#weak/"]').forEach((a) => a.onclick = (e) => {
      if (dirty && !confirm('입력한 점수를 아직 저장하지 않았어요. 저장하지 않고 취약 체크로 갈까요?\n(먼저 [💾 전체 저장]을 누르는 걸 권해요)')) e.preventDefault();
    });

    // Enter 키로 다음 학생 점수칸 이동
    const inputs = [...$view.querySelectorAll('.score-input')];
    inputs.forEach((inp, i) => inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || inp).focus(); inputs[i + 1]?.select(); }
    }));

    onSubmit(document.getElementById('scoreForm'), async (f) => {
      const rows = students.map((s) => {
        const raw = f[`score_${s.id}`].value;
        return { studentId: s.id, name: s.name, score: raw === '' ? null : Number(raw), feedback: f[`fb_${s.id}`].value.trim() };
      });
      const bad = rows.find((r) => r.score !== null && (r.score < 0 || r.score > t.maxScore));
      if (bad) throw new Error(`${bad.name}: 점수는 0~${t.maxScore} 사이여야 합니다.`);
      await Store.saveScores(t.id, rows);
      UI.toast('성적과 피드백을 저장했습니다.');
    }, '저장 중...');
  }

  /* ---------- 시작 ---------- */
  document.getElementById('logoutBtn').onclick = async () => { await Store.signOut(); render(); };
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#homework/')) hwFilter = 'all'; render(); window.scrollTo(0, 0); });
  UI.bindDownloads(document);
  // 학생이 숙제를 제출하면 자동 반영 (입력 중일 때는 건너뜀)
  Store.onChange(() => {
    const ae = document.activeElement;
    if (ae && ae !== document.body && $view.contains(ae)) return;
    if (vidBusy && location.hash.startsWith('#videos')) return;
    render();
  });

  (async function boot() {
    if (!Store.client) {
      document.querySelector('.layout').classList.add('hidden');
      const box = document.createElement('div'); box.innerHTML = UI.setupNotice(); document.body.appendChild(box);
      return;
    }
    try { await Store.init(); }
    catch (e) { console.error(e); UI.toast(UI.errMsg(e), 'error'); }
    render();
  })();
})();

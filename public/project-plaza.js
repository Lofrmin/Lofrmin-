// 项目广场页面交互：搜索过滤、清除、Ctrl K、筛选与范围选中态
const searchInput = document.querySelector('#plaza-search');
const searchCards = [...document.querySelectorAll('.feed-card')];
const feedEmpty = document.querySelector('#feed-empty');
const clearButton = document.querySelector('.search-box__clear');

function applySearch() {
  const keyword = searchInput.value.trim().toLowerCase();
  let visible = 0;
  searchCards.forEach(card => {
    const matched = !keyword || card.dataset.search.toLowerCase().includes(keyword);
    card.hidden = !matched;
    if (matched) visible += 1;
  });
  feedEmpty.hidden = visible > 0;
}

searchInput.addEventListener('input', applySearch);
clearButton.addEventListener('click', () => {
  searchInput.value = '';
  searchInput.focus();
  applySearch();
});

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    searchInput.focus();
  }
});

document.querySelectorAll('.search-scope button').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.search-scope button').forEach(item => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
  });
});

const filterButton = document.querySelector('.filter-btn');
filterButton.addEventListener('click', () => {
  const active = filterButton.classList.toggle('is-active');
  filterButton.setAttribute('aria-pressed', String(active));
});

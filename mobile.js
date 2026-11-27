const filterToggle = document.getElementById('filter-toggle');
const practiceFilters = document.getElementById('practice-filters');

filterToggle.addEventListener('click', () => {
  const expanded = String(filterToggle.getAttribute('aria-expanded') === 'false');
  filterToggle.setAttribute('aria-expanded', expanded);
  practiceFilters.dataset.expanded = expanded;
});

export function projectCard(project) {
  return `<article><h2>${project.name}</h2><p>${project.values.join(' · ')}</p><p><a href="${project.repository}">${project.repository}</a></p></article>`;
}

export function renderDirectory(projects, target) {
  target.innerHTML = `<section class="cards">${projects.map(projectCard).join('')}</section>`;
}

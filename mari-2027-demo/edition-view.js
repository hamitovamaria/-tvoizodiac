function renderEdition(content, image, alt) {
  const article = document.createElement('article');
  article.className = 'edition';
  const cover = document.createElement('img');
  cover.src = image;
  cover.alt = alt;
  cover.className = 'edition-cover';
  const body = document.createElement('div');
  body.className = 'edition-body';
  const add = (parent, tag, value) => {
    const element = document.createElement(tag);
    element.textContent = value;
    parent.append(element);
    return element;
  };
  const addSectionLink = (navigation, label, section) => {
    const link = add(navigation, 'a', label);
    link.href = `#${section.id}`;
    section.tabIndex = -1;
    link.addEventListener('click', event => {
      event.preventDefault();
      section.scrollIntoView();
      section.focus({ preventScroll: true });
    });
  };
  add(body, 'h3', content.title);
  add(body, 'p', content.basis).className = 'edition-basis';
  add(body, 'p', content.opening);
  const chapterNav = content.chapterNavigation ? add(body, 'nav', '') : null;
  if (chapterNav) {
    chapterNav.className = 'chapter-nav';
    chapterNav.setAttribute('aria-label', 'Оглавление журнала');
    add(chapterNav, 'h4', 'Оглавление');
  }
  for (const [index, chapter] of content.chapters.entries()) {
    const section = document.createElement('section');
    section.className = 'edition-chapter';
    if (chapterNav) {
      section.id = `${content.chapterNavigation}-chapter-${index + 1}`;
      addSectionLink(chapterNav, chapter.title, section);
    }
    add(section, 'h4', chapter.title);
    if (chapter.note) add(section, 'p', chapter.note).className = 'edition-basis';
    chapter.paragraphs.forEach(text => add(section, 'p', text));
    if (chapter.practice) add(section, 'p', chapter.practice).className = 'edition-practice';
    body.append(section);
  }
  if (content.calendar) {
    const calendar = document.createElement('section');
    calendar.className = 'edition-chapter edition-calendar';
    const calendarKey = content.chapterNavigation ?? 'edition';
    calendar.id = `${calendarKey}-calendar`;
    if (chapterNav) addSectionLink(chapterNav, 'Календарь на 12 месяцев', calendar);
    add(calendar, 'h4', 'Календарь на 12 месяцев');
    const navigation = document.createElement('nav');
    navigation.className = 'month-nav';
    navigation.setAttribute('aria-label', 'Месяцы календаря');
    calendar.append(navigation);
    for (const [index, month] of content.calendar.entries()) {
      const monthSection = document.createElement('section');
      monthSection.className = 'edition-month';
      monthSection.id = `${calendarKey}-month-${index + 1}`;
      addSectionLink(navigation, monthNames[index], monthSection);
      add(monthSection, 'p', month.label).className = 'label';
      add(monthSection, 'h5', month.title);
      month.paragraphs.forEach(text => add(monthSection, 'p', text));
      calendar.append(monthSection);
    }
    body.append(calendar);
  }
  add(body, 'blockquote', content.closing);
  article.append(cover, body);
  return article;
}

function renderOrderEditions({ type, chart, partner, date, portrait, solar, generated, sign, sunName }, downloadPdf) {
  if (generated) return renderEditionList(generated, sign, portrait, sunName, downloadPdf);
  if (!solar) {
    const { sign, number, signText: [sunName] } = getResult(date, astrologyCopy, yearCopy);
    solar = { sign, number, sunName };
  }
  const { number } = solar;
  const items = [];
  if (type === 'compatibility' || type === 'bundle') items.push(makePairEdition(chart, partner));
  if (type === 'money' || type === 'bundle') items.push(makeMoneyEdition(chart, number));
  if (type === 'year' || type === 'bundle') items.push(makeYearEdition(chart, number));
  return renderEditionList(items, solar.sign, portrait, solar.sunName);
}

function renderEditionList(items, sign, portrait, sunName, downloadPdf) {
  const cover = getZodiacCover(sign, portrait);
  const alt = `Зодиакальная иллюстрация · ${sunName}`;
  return items.map(content => {
    const article = renderEdition(content, cover, alt);
    if (items.length > 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'edition-print';
      button.textContent = downloadPdf ? 'Скачать этот журнал в PDF' : 'Сохранить этот журнал в PDF';
      button.addEventListener('click', () => {
        if (downloadPdf) return downloadPdf(content.chapterNavigation);
        article.classList.add('edition-print-target');
        window.addEventListener('afterprint', () => article.classList.remove('edition-print-target'), { once: true });
        window.print();
      });
      article.querySelector('h3').after(button);
    }
    return article;
  });
}

// MEDJAY header Courses dropdown: tap/click on mobile, keyboard on desktop.
// Syncs aria-expanded; adds Esc / arrow-key handling and outside-tap closing.
// Keyboard: Enter/Space or ArrowDown on the button opens the panel, Tab
// moves through the links, tabbing past the last link closes it. (Opening
// on focus would fight the click toggle: tap focuses, then click closes.)
(function () {
  var items = document.querySelectorAll('.navlinks > li.has-dropdown');
  items.forEach(function (li) {
    var btn = li.querySelector('.nav-dropdown-btn');
    var links = Array.prototype.slice.call(li.querySelectorAll('.nav-dropdown a'));
    if (!btn) return;

    function setOpen(open) {
      li.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    function isOpen() { return li.classList.contains('open'); }

    btn.addEventListener('click', function () {
      var open = !isOpen();
      setOpen(open);
    });

    li.addEventListener('focusout', function (e) {
      if (!li.contains(e.relatedTarget)) setOpen(false);
    });

    li.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) {
        setOpen(false);
        btn.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
        var i = links.indexOf(document.activeElement);
        (links[i + 1] || links[0]).focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setOpen(true);
        var j = links.indexOf(document.activeElement);
        (j <= 0 ? btn : links[j - 1]).focus();
      } else if (e.key === 'Home' && links.length) {
        e.preventDefault();
        links[0].focus();
      } else if (e.key === 'End' && links.length) {
        e.preventDefault();
        links[links.length - 1].focus();
      }
    });

    document.addEventListener('click', function (e) {
      if (!li.contains(e.target) && isOpen()) setOpen(false);
    });
  });
})();

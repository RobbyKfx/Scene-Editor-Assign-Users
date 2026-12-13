/* app.js - behavior for the Scene Editor prototype ("assign speakers to a scene").
   The DS (ds/ds.js) already runs the autocomplete, switch and toast; this file keeps the
   scene state, draws the stage and the speaker list from it, and reacts to DS events. */

(function () {
  'use strict';

  var data = window.APP_DATA;
  var MAX_RESULTS = 5;      // people shown in the search menu at once
  var MAX_SLOTS = 10;       // the most speakers any layout shows

  var layouts = {};
  data.layouts.forEach(function (l) { layouts[l.id] = l; });
  var people = {};
  data.people.forEach(function (p) { people[p.id] = p; });

  // ----- State -----
  // assignments[i] = person id in slot i, or null. A slot keeps its person when a layout
  // or the slider hides it, so trying another layout never loses work; only the slots the
  // layout shows ("active" slots) are part of the scene.
  var state = {
    layout: data.scene.layout,
    counts: {},                 // speakers shown, remembered per layout
    assignments: [],
    stageBackground: data.scene.stageBackground,
    picker: null,               // { slot, anchor, source } while the assign popover is open
    committedCount: 0           // speakers shown before the current slider drag
  };
  data.layouts.forEach(function (l) { state.counts[l.id] = l.defaultSpeakers; });
  for (var s = 0; s < MAX_SLOTS; s++) state.assignments.push(data.scene.assignments[s] || null);

  // ----- Elements -----
  var stage = document.getElementById('stage');
  var stageSpeakers = document.getElementById('stage-speakers');
  var stageContent = document.getElementById('stage-content');
  var panel = document.getElementById('settings-panel');
  var countSection = document.getElementById('speaker-count-section');
  var slider = document.getElementById('speaker-count');
  var sliderTicks = document.getElementById('speaker-count-ticks');
  var speakersCount = document.getElementById('speakers-count');
  var speakersHelp = document.getElementById('speakers-help');
  var speakerList = document.getElementById('speaker-list');
  var audioSection = document.getElementById('audio-section');
  var contentSection = document.getElementById('content-section');
  var stageBgRow = document.getElementById('stage-bg-row');
  var popover = document.getElementById('assign-popover');
  var popoverTitle = document.getElementById('assign-popover-title');
  var autocomplete = document.getElementById('assign-autocomplete');
  var assignInput = document.getElementById('assign-input');
  var assignMenu = document.getElementById('assign-menu');
  var assignEmpty = assignMenu.querySelector('.ds-autocomplete-empty');
  var assignEmptyTitle = document.getElementById('assign-empty-title');

  // Arrow under a DS tooltip that sits below its trigger (markup from DS-GUIDE.md)
  var TOOLTIP_ARROW_BOTTOM = '<svg width="14" height="9" viewBox="0 0 14 9" fill="none"><path d="M0 9L5.4 2Q7 0 8.6 2L14 9Z" fill="currentColor"/></svg>';

  // ----- Small helpers -----
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, size, className) {
    var node = document.createElement('ds-icon');
    node.setAttribute('name', name);
    node.setAttribute('size', String(size));
    if (className) node.className = className;
    return node;
  }

  function initialsOf(name) {
    var parts = name.trim().split(/\s+/);
    return parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : '');
  }

  // DS Initials (round), decorative: the name is always written next to it
  function avatar(person, size) {
    var node = el('span', 'ds-initials ds-initials-' + size + ' ds-initials-round', initialsOf(person.name));
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  // A small icon button with a DS tooltip below it
  function iconButton(iconName, label, action, slot, source) {
    var wrap = el('div', 'ds-tooltip-trigger');
    var btn = el('button', 'ds-btn ds-btn-sm ds-btn-secondary ds-btn-icon');
    btn.type = 'button';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('data-action', action);
    btn.setAttribute('data-slot', String(slot));
    if (source) btn.setAttribute('data-source', source);
    if (action === 'assign') btn.setAttribute('aria-haspopup', 'dialog');
    btn.appendChild(icon(iconName, 16));
    var tip = el('div', 'ds-tooltip ds-tooltip-bottom');
    tip.appendChild(el('div', 'ds-tooltip-body', label));
    var arrow = el('div', 'ds-tooltip-arrow');
    arrow.innerHTML = TOOLTIP_ARROW_BOTTOM;
    tip.appendChild(arrow);
    wrap.appendChild(btn);
    wrap.appendChild(tip);
    return wrap;
  }

  function activeCount() {
    return state.counts[state.layout];
  }

  function personIn(slot) {
    var id = state.assignments[slot];
    return id ? people[id] : null;
  }

  function assignedActiveCount() {
    var n = 0;
    for (var i = 0; i < activeCount(); i++) if (state.assignments[i]) n++;
    return n;
  }

  function listNames(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  // ----- Render: settings panel -----
  function renderViewOptions() {
    var radios = document.querySelectorAll('.app-view-option-input');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === state.layout;
  }

  function renderSlider() {
    var layout = layouts[state.layout];
    // A slider only makes sense when the layout can show more than one speaker
    countSection.hidden = layout.maxSpeakers < 2;
    if (countSection.hidden) return;

    var count = activeCount();
    slider.max = String(layout.maxSpeakers);
    slider.value = String(count);
    slider.style.setProperty('--app-slider-ratio', String((count - 1) / (layout.maxSpeakers - 1)));
    slider.setAttribute('aria-valuetext', count + (count === 1 ? ' speaker' : ' speakers'));

    sliderTicks.innerHTML = '';
    for (var i = 1; i <= layout.maxSpeakers; i++) {
      var tick = el('span', 'app-slider-tick', String(i));
      if (i === count) tick.setAttribute('aria-current', 'true');
      sliderTicks.appendChild(tick);
    }
  }

  function renderSpeakerList() {
    var layout = layouts[state.layout];
    var count = activeCount();
    var assigned = assignedActiveCount();
    speakerList.innerHTML = '';

    if (count === 0) {
      speakersCount.textContent = '';
      speakersHelp.textContent = layout.label + ' doesn’t show speakers, so there is no one to assign.';
      return;
    }

    speakersCount.textContent = assigned + ' of ' + count + ' assigned';
    speakersHelp.textContent = assigned
      ? 'Assigned people are brought on stage when this scene is presented. Everyone else is hidden.'
      : 'Assign people to bring them on stage automatically when this scene is presented.';

    for (var i = 0; i < count; i++) speakerList.appendChild(buildSpeakerRow(i));
  }

  function buildSpeakerRow(slot) {
    var person = personIn(slot);
    var row = el('li', 'app-speaker-row');
    row.setAttribute('data-slot', String(slot));
    if (state.picker && state.picker.slot === slot) row.classList.add('app-active');

    var index = el('span', 'app-speaker-index', String(slot + 1));
    index.setAttribute('aria-hidden', 'true');
    row.appendChild(index);

    var main = el('button', 'app-speaker-main');
    main.type = 'button';
    main.setAttribute('data-action', 'assign');
    main.setAttribute('data-slot', String(slot));
    main.setAttribute('data-source', 'panel');
    main.setAttribute('aria-haspopup', 'dialog');

    if (person) {
      main.setAttribute('aria-label', 'Speaker ' + (slot + 1) + ': ' + person.name + '. Change');
      main.appendChild(avatar(person, 'sm'));
      main.appendChild(el('span', 'app-speaker-name', person.name));
      row.appendChild(main);

      var remove = el('button', 'ds-btn ds-btn-sm ds-btn-secondary ds-btn-borderless ds-btn-icon');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + person.name + ' from speaker ' + (slot + 1));
      remove.setAttribute('data-action', 'unassign');
      remove.setAttribute('data-slot', String(slot));
      remove.setAttribute('data-source', 'panel');
      remove.appendChild(icon('close', 16));
      row.appendChild(remove);
    } else {
      main.classList.add('app-speaker-main-empty');
      main.setAttribute('aria-label', 'Assign speaker ' + (slot + 1));
      var placeholder = el('span', 'app-speaker-placeholder');
      placeholder.appendChild(icon('plus', 16));
      main.appendChild(placeholder);
      main.appendChild(el('span', 'app-speaker-name', 'Assign speaker'));
      row.appendChild(main);
    }
    return row;
  }

  function renderPanelSections() {
    var layout = layouts[state.layout];
    audioSection.hidden = !layout.hasContent;
    contentSection.hidden = !layout.hasContent;
    stageBgRow.hidden = !state.stageBackground;
  }

  // ----- Render: stage preview -----
  function gridFor(count) {
    var cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 6 ? 3 : count <= 8 ? 4 : count === 9 ? 3 : 5;
    return { cols: cols, rows: Math.ceil(count / cols) };
  }

  function renderStage() {
    var layout = layouts[state.layout];
    var count = activeCount();
    stage.setAttribute('data-layout', layout.id);
    stage.setAttribute('data-count', String(count));
    stage.setAttribute('data-bg', state.stageBackground ? 'on' : 'off');
    // The gallery row is short: show less inside each slot
    stage.setAttribute('data-density', layout.id === 'gallery' ? 'compact' : 'regular');

    stageContent.hidden = !layout.hasContent;
    stageSpeakers.hidden = count === 0;
    stageSpeakers.innerHTML = '';

    if (layout.id === 'speaker-only' && count !== 3) {
      var grid = gridFor(count);
      stageSpeakers.style.setProperty('--app-cols', String(grid.cols));
      stageSpeakers.style.setProperty('--app-rows', String(grid.rows));
    } else {
      // 3 speakers use the two-plus-one arrangement from app.css
      stageSpeakers.style.setProperty('--app-cols', '2');
      stageSpeakers.style.setProperty('--app-rows', '2');
    }

    for (var i = 0; i < count; i++) stageSpeakers.appendChild(buildSlot(i, layout.id === 'gallery'));
  }

  function buildSlot(slot, compact) {
    var person = personIn(slot);
    var node = el('div', 'app-slot');
    node.setAttribute('data-slot', String(slot));
    if (state.picker && state.picker.slot === slot) node.classList.add('app-active');

    var number = el('span', 'ds-badge ds-badge-sm app-slot-number', String(slot + 1));
    number.setAttribute('aria-hidden', 'true');
    node.appendChild(number);

    var body = el('div', 'app-slot-body');
    if (person) {
      body.appendChild(avatar(person, compact ? 'sm' : 'lg'));
      body.appendChild(el('span', 'app-slot-name', person.name));
      body.appendChild(el('span', 'app-slot-role', person.title));
      node.appendChild(body);

      var actions = el('div', 'app-slot-actions');
      actions.appendChild(iconButton('edit', 'Change speaker ' + (slot + 1), 'assign', slot, 'stage'));
      actions.appendChild(iconButton('close', 'Remove ' + person.name, 'unassign', slot, 'stage'));
      node.appendChild(actions);
    } else {
      body.appendChild(icon('user', 24, 'app-slot-placeholder'));
      var assign = el('button', 'ds-btn ds-btn-sm ds-btn-secondary');
      assign.type = 'button';
      assign.setAttribute('data-action', 'assign');
      assign.setAttribute('data-slot', String(slot));
      assign.setAttribute('data-source', 'stage');
      assign.setAttribute('aria-haspopup', 'dialog');
      assign.setAttribute('aria-label', 'Assign speaker ' + (slot + 1));
      assign.appendChild(icon('plus', 16));
      assign.appendChild(document.createTextNode('Assign'));
      body.appendChild(assign);
      node.appendChild(body);
    }
    return node;
  }

  function render() {
    renderViewOptions();
    renderSlider();
    renderSpeakerList();
    renderPanelSections();
    renderStage();
  }

  // ----- Assign popover -----
  // The options: an empty search shows the first people of the organization; typing
  // searches name and email. Someone already in the scene stays pickable (picking moves them).
  function renderOptions(query) {
    var q = query.trim().toLowerCase();
    var options = assignMenu.querySelectorAll('.ds-select-item');
    for (var i = 0; i < options.length; i++) options[i].remove();

    var matches = data.people.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) >= 0 || p.email.toLowerCase().indexOf(q) >= 0;
    }).slice(0, MAX_RESULTS);

    assignEmptyTitle.textContent = 'No one found for “' + query.trim() + '”';

    matches.forEach(function (p, i) {
      var opt = el('button', 'ds-select-item');
      opt.type = 'button';
      opt.setAttribute('role', 'option');
      opt.setAttribute('tabindex', '-1');
      opt.setAttribute('data-value', p.id);
      // Highlight the first result so Enter picks it
      if (i === 0) opt.classList.add('ds-autocomplete-active');

      opt.appendChild(avatar(p, 'sm'));
      var text = el('span', 'app-person-text');
      text.appendChild(el('span', 'ds-select-item-label', p.name));
      text.appendChild(el('span', 'ds-select-item-desc', p.email));
      opt.appendChild(text);

      var inSlot = state.assignments.indexOf(p.id);
      if (state.picker && inSlot === state.picker.slot) {
        opt.setAttribute('aria-selected', 'true');
        opt.appendChild(icon('check', 16, 'ds-select-item-trailing'));
      } else if (inSlot >= 0 && inSlot < activeCount()) {
        opt.appendChild(el('span', 'ds-badge ds-badge-sm app-person-slot', 'Speaker ' + (inSlot + 1)));
      }
      assignMenu.insertBefore(opt, assignEmpty);
    });
  }

  function spaceToken(name, fallback) {
    var value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return isNaN(value) ? fallback : value;
  }

  // Next to the slot (or the panel row) it belongs to, so the slot stays visible: to its right,
  // else to its left, else under the trigger. Moved up when the popover plus its menu
  // would leave the window.
  function positionPopover(anchor) {
    var gap = spaceToken('--ds-space-2', 8);
    var host = anchor.closest('.app-slot, .app-speaker-row') || anchor;
    var rect = host.getBoundingClientRect();
    var width = popover.offsetWidth;
    var menuHeight = parseFloat(getComputedStyle(assignMenu).maxHeight) || 320;
    var needed = popover.offsetHeight + gap + menuHeight;
    var top = rect.top;
    var left;

    if (rect.right + gap + width <= window.innerWidth - gap) {
      left = rect.right + gap;
    } else if (rect.left - gap - width >= gap) {
      left = rect.left - gap - width;
    } else {
      var trigger = anchor.getBoundingClientRect();
      top = trigger.bottom + gap;
      left = trigger.left + trigger.width / 2 - width / 2;
      left = Math.max(gap, Math.min(left, window.innerWidth - width - gap));
    }
    if (top + needed > window.innerHeight - gap) top = Math.max(gap, window.innerHeight - gap - needed);

    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
  }

  function markActive() {
    var marked = document.querySelectorAll('.app-active');
    for (var i = 0; i < marked.length; i++) marked[i].classList.remove('app-active');
    if (!state.picker) return;
    var nodes = document.querySelectorAll('.app-slot[data-slot="' + state.picker.slot + '"], .app-speaker-row[data-slot="' + state.picker.slot + '"]');
    for (var j = 0; j < nodes.length; j++) nodes[j].classList.add('app-active');
  }

  function openPicker(slot, anchor, source) {
    state.picker = { slot: slot, anchor: anchor, source: source };
    popoverTitle.textContent = (personIn(slot) ? 'Change speaker ' : 'Assign speaker ') + (slot + 1);
    assignInput.value = '';
    renderOptions('');
    popover.hidden = false;
    positionPopover(anchor);
    markActive();
    assignInput.focus();   // the DS opens the menu on focus
  }

  // restoreFocus: put the keyboard focus back on the button that opened the popover
  function closePicker(restoreFocus) {
    if (!state.picker) return;
    var picker = state.picker;
    state.picker = null;
    popover.hidden = true;
    assignInput.blur();
    markActive();
    if (restoreFocus) focusTrigger(picker.slot, picker.source);
  }

  function focusTrigger(slot, source) {
    var trigger = document.querySelector('[data-action="assign"][data-source="' + source + '"][data-slot="' + slot + '"]');
    if (trigger) trigger.focus();
  }

  // ----- Changing the scene -----
  function assign(slot, personId) {
    var person = people[personId];
    var from = state.assignments.indexOf(personId);
    var displaced = state.assignments[slot];
    var source = state.picker ? state.picker.source : 'stage';

    if (from !== slot) {
      state.assignments[slot] = personId;
      if (from >= 0) {
        // Already in the scene: move them here; whoever was here takes their old slot
        state.assignments[from] = displaced || null;
        if (from < activeCount()) {
          DS.showToast({
            type: 'info',
            message: displaced
              ? person.name + ' and ' + people[displaced].name + ' swapped places'
              : person.name + ' moved to speaker ' + (slot + 1)
          });
        }
      }
    }
    closePicker(false);
    render();
    focusTrigger(slot, source);
  }

  function unassign(slot, source) {
    state.assignments[slot] = null;
    if (state.picker) closePicker(false);
    render();
    focusTrigger(slot, source);
  }

  // Tell the user when a layout or slider change hides people they assigned
  function announceHidden(previousCount) {
    var count = activeCount();
    var names = [];
    for (var i = count; i < previousCount; i++) {
      if (state.assignments[i]) names.push(people[state.assignments[i]].name);
    }
    if (!names.length) return;
    var layout = layouts[state.layout];
    var reason = count === 0
      ? layout.label + ' doesn’t show speakers'
      : 'this scene now shows ' + count + (count === 1 ? ' speaker' : ' speakers');
    DS.showToast({
      type: 'warning',
      message: listNames(names) + ' won\u2019t appear: ' + reason + '.',
      duration: 7000
    });
  }

  function setLayout(id) {
    if (id === state.layout) return;
    var previousCount = activeCount();
    state.layout = id;
    state.committedCount = activeCount();
    render();
    announceHidden(previousCount);
  }

  // ----- Events -----
  document.addEventListener('change', function (e) {
    if (e.target.matches('.app-view-option-input') && e.target.checked) setLayout(e.target.value);
    // Slider released: now it is worth saying who got hidden
    if (e.target === slider) {
      var previous = state.committedCount;
      state.committedCount = activeCount();
      announceHidden(previous);
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target === slider) {
      state.counts[state.layout] = Number(slider.value);
      renderSlider();
      renderSpeakerList();
      renderStage();
    }
    // Search typed in the popover (ds.js has already handled the event; we fill the menu)
    if (e.target === assignInput) renderOptions(assignInput.value);
  });

  document.addEventListener('ds-change', function (e) {
    // A person was picked in the autocomplete, or its clear (x) was used
    if (e.target === autocomplete) {
      if (!state.picker) return;
      if (e.detail.value) assign(state.picker.slot, e.detail.value);
      else renderOptions('');
      return;
    }
    if (e.target.id === 'stage-bg-switch') {
      state.stageBackground = e.detail.value;
      renderPanelSections();
      renderStage();
    }
  });

  document.addEventListener('click', function (e) {
    var target = e.target;
    var actionEl = target.closest('[data-action]');
    var action = actionEl && actionEl.getAttribute('data-action');

    if (action === 'assign') {
      var slot = Number(actionEl.getAttribute('data-slot'));
      var source = actionEl.getAttribute('data-source');
      // Clicking the trigger of the open popover closes it
      if (state.picker && state.picker.slot === slot && state.picker.source === source) closePicker(true);
      else openPicker(slot, actionEl, source);
      return;
    }
    if (action === 'unassign') {
      unassign(Number(actionEl.getAttribute('data-slot')), actionEl.getAttribute('data-source'));
      return;
    }
    if (action === 'close-assign') {
      closePicker(true);
      return;
    }
    if (action === 'add-to-storyboard') {
      var assigned = assignedActiveCount();
      DS.setProcessing(actionEl, true);
      setTimeout(function () {
        DS.setProcessing(actionEl, false);
        DS.showToast({
          type: 'success',
          message: assigned
            ? 'Scene added to storyboard with ' + assigned + (assigned === 1 ? ' assigned speaker' : ' assigned speakers')
            : 'Scene added to storyboard'
        });
      }, 600);
      return;
    }

    // Clicking anywhere on a stage slot works like its Assign / Change button
    var slotEl = target.closest('.app-slot');
    if (slotEl && !target.closest('button')) {
      var trigger = slotEl.querySelector('[data-action="assign"]');
      if (trigger) trigger.click();
    }
  });

  // Click outside the popover closes it (its own trigger is handled in the click above)
  document.addEventListener('mousedown', function (e) {
    if (!state.picker) return;
    if (popover.contains(e.target)) return;
    var slotEl = e.target.closest('.app-slot, .app-speaker-row');
    if (slotEl && Number(slotEl.getAttribute('data-slot')) === state.picker.slot &&
        e.target.closest('[data-action="assign"], .app-slot') && !e.target.closest('[data-action="unassign"]')) return;
    closePicker(false);
  });

  // Escape closes the whole popover at once (before ds.js only closes the menu)
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.picker) {
      e.preventDefault();
      closePicker(true);
    }
  }, true);

  // Tabbing out of the popover closes it
  popover.addEventListener('focusout', function (e) {
    if (!state.picker) return;
    if (e.relatedTarget && !popover.contains(e.relatedTarget)) closePicker(false);
  });

  window.addEventListener('resize', function () { closePicker(false); });
  panel.addEventListener('scroll', function () { closePicker(false); });

  // Hovering a slot on the stage highlights its row in the panel, and the other way round
  var linkedSlot = null;
  function setLinked(slot) {
    if (slot === linkedSlot) return;
    linkedSlot = slot;
    var old = document.querySelectorAll('.app-linked');
    for (var i = 0; i < old.length; i++) old[i].classList.remove('app-linked');
    if (slot === null) return;
    var nodes = document.querySelectorAll('.app-slot[data-slot="' + slot + '"], .app-speaker-row[data-slot="' + slot + '"]');
    for (var j = 0; j < nodes.length; j++) nodes[j].classList.add('app-linked');
  }
  document.addEventListener('mouseover', function (e) {
    var node = e.target.closest ? e.target.closest('.app-slot, .app-speaker-row') : null;
    setLinked(node ? node.getAttribute('data-slot') : null);
  });

  // ----- Start -----
  document.getElementById('content-name').textContent = data.scene.content.name;
  document.getElementById('stage-pager-text').textContent = '1/' + data.scene.content.slides;
  state.committedCount = activeCount();
  render();
})();

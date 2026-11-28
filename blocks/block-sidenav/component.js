import { LitElement, html, css } from 'lit'
import { unsafeSVG } from 'lit/directives/unsafe-svg.js'
import { fetchIcon } from '../shared/icons.js'
import { DarkMode } from '../shared/theme.js'

/**
 * Asked of a block that might be hiding the element the event was dispatched on — the app sends it at
 * a heading before scrolling to it (`helpers/anchors.js`). Matched by name only, as `block-tabs` does.
 */
const REVEAL_EVENT = 'block-reveal'

/** The `scroll-margin-top: 1.25rem` that `_page-contents.scss` gives every heading, in pixels. */
const HEADING_CLEARANCE = 20

/** The status lights a section may ask for. Anything else is no light, since it lands in a class. */
const STATUSES = new Set(['positive', 'warning', 'negative', 'neutral'])

const HEADING = /^H([1-6])$/

/** `a | b | c` as `['a', 'b', 'c']`: one entry per section, in order, blanks kept as blanks. */
function splitList(value) {
  return (value ?? '').split('|').map((entry) => entry.trim())
}

/**
 * Block Sidenav
 *
 * The admin area's module list (the Storage screen) as a block for a page: a dark column of rows —
 * icon, label, caption, status light — beside a panel showing the content of the row picked.
 *
 * **One tag, and headings are the sections.** It is meant to be installed as a `.wkblock`, and a
 * package carries one block and nothing else: a child block is refused, and the sanitizer only lets
 * through the tags of blocks it knows, so a `block-sidenav-item` of its own would be stripped from
 * every page saved. So the body is ordinary content, and every heading at the highest level found
 * directly inside it starts a section, its text being the row's label. That also puts each section in
 * the page contents for free, and a link to the heading opens its section (`block-reveal`).
 *
 * What a heading cannot say — the icon, the caption and the status light — are props on the block,
 * each a `|`-separated list read in the order the sections come in.
 *
 * Nothing is moved: the content stays where the page put it, in the light DOM, styled by the
 * article's stylesheet, and the sections not showing are hidden element by element.
 */
export class BlockSidenavElement extends LitElement {
  static definition = {
    block: 'sidenav',
    version: '1.0.0',
    name: 'Sidebar',
    description:
      'Lists the sections of its content in a sidebar and shows the one picked beside it.',
    icon: 'list',
    props: [
      {
        name: 'icons',
        type: 'string',
        label: 'Icons',
        hint: 'Iconify references, one per section in order, separated by |. e.g. mdi:database | mdi:git'
      },
      {
        name: 'captions',
        type: 'string',
        label: 'Captions',
        hint: 'A line under each label, one per section in order, separated by |.'
      },
      {
        name: 'statuses',
        type: 'string',
        label: 'Status Lights',
        hint: 'positive, warning, negative, neutral or blank, one per section in order, separated by |.'
      }
    ],
    template: `## First section
Content of the first section.

## Second section
Content of the second section.`,
    asciidocTemplate: `== First section
Content of the first section.

== Second section
Content of the second section.`
  }

  static get styles() {
    return css`
      :host {
        display: block;
      }

      .sidenav {
        display: flex;
        align-items: flex-start;
        gap: 16px;
        margin-bottom: 16px;
      }

      /* -> Dark in both themes, as the admin area's list is */
      .nav {
        flex: none;
        width: 280px;
        max-width: 100%;
        padding: 8px 0;
        border-radius: 6px;
        background-color: #0d1117;
        box-shadow:
          0 1px 3px rgb(0 0 0 / 0.2),
          0 1px 2px rgb(0 0 0 / 0.12);
      }

      .item {
        display: flex;
        align-items: center;
        gap: 16px;
        width: 100%;
        min-height: 64px;
        padding: 8px 16px;
        border: 0;
        background-color: transparent;
        color: #fff;
        font: inherit;
        line-height: 1.4;
        text-align: start;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .item:hover:not(.is-active) {
        background-color: rgb(255 255 255 / 0.06);
      }
      .item:focus-visible {
        outline: 2px solid #fff;
        outline-offset: -4px;
      }
      .item.is-active {
        background-color: var(--q-primary, #1976d2);
      }
      .item svg {
        width: 28px;
        height: 28px;
        flex-shrink: 0;
      }

      .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
      }
      .label {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
      .caption {
        color: rgb(255 255 255 / 0.6);
        font-size: 0.875em;
        overflow-wrap: anywhere;
      }
      .item.is-active .caption {
        color: rgb(255 255 255 / 0.8);
      }

      /* -> The admin area's StatusLight: a rounded bar the height of the row's text, glowing */
      .light {
        flex: none;
        align-self: stretch;
        width: 5px;
        margin: 4px 0;
        border-radius: 5px;
        background-color: currentColor;
        background-image: linear-gradient(to bottom, transparent, rgb(255 255 255 / 0.4));
        box-shadow: 0 0 5px 1px currentColor;
      }
      .light.positive {
        color: var(--q-positive, #02c39a);
      }
      .light.warning {
        color: var(--q-warning, #f99d4d);
      }
      .light.negative {
        color: var(--q-negative, #f03a47);
      }
      .light.neutral {
        color: #9e9e9e;
        box-shadow: none;
      }

      .panel {
        flex: 1;
        min-width: 0;
        padding: 16px 20px;
        border: 1px solid var(--sidenav-border);
        border-radius: 6px;
        background-color: var(--sidenav-panel-bg);
        box-shadow:
          0 1px 3px rgb(0 0 0 / 0.1),
          0 1px 2px rgb(0 0 0 / 0.06);
      }
      :host([dark]) .panel {
        box-shadow:
          0 1px 3px rgb(0 0 0 / 0.5),
          0 1px 2px rgb(0 0 0 / 0.35);
      }

      /*
        A phone has no room beside the panel: the list goes above it, full width. 599.98px is the app's
        phone breakpoint, written out because a block cannot read the app's Sass. (No backticks in
        this stylesheet: it is a template literal.)
      */
      @media (max-width: 599.98px) {
        .sidenav {
          flex-direction: column;
          align-items: stretch;
        }
        .nav {
          width: auto;
        }
        .panel {
          padding: 12px;
        }
      }

      /* -> On paper the list goes and every section prints: see the beforeprint handler */
      @media print {
        .nav {
          display: none;
        }
        .sidenav {
          display: block;
        }
        .panel,
        :host([dark]) .panel {
          padding: 8px;
          box-shadow: none;
        }
      }

      :host {
        --sidenav-border: #e0e0e0;
        --sidenav-panel-bg: #fff;
      }
      @media not print {
        :host([dark]) {
          --sidenav-border: rgba(255, 255, 255, 0.15);
          --sidenav-panel-bg: #1e232a;
        }
      }
    `
  }

  static get properties() {
    return {
      icons: { type: String },
      captions: { type: String },
      statuses: { type: String },
      _sections: { state: true },
      // -> Which section is open, zero-based
      active: { type: Number }
    }
  }

  constructor() {
    super()
    this._sections = []
    this.active = 0
    this._printing = false
    this._onReveal = this._onReveal.bind(this)
    this._onHashChange = () => this._revealFromHash()
    this._onBeforePrint = () => {
      this._printing = true
      this._showActive()
    }
    this._onAfterPrint = () => {
      this._printing = false
      this._showActive()
    }
    this._darkMode = new DarkMode(this)
  }

  /**
   * Split the content into sections, one per heading at the highest level found directly inside.
   * Whatever comes before the first heading belongs to the first section.
   */
  _collectSections() {
    const children = [...this.children]
    const levels = children.map((el) => HEADING.exec(el.tagName)?.[1]).filter(Boolean)
    if (levels.length < 1) {
      this._sections = []
      return
    }
    const level = String(Math.min(...levels.map(Number)))
    const sections = []
    let lead = []
    for (const el of children) {
      if (HEADING.exec(el.tagName)?.[1] === level) {
        sections.push({ heading: el, elements: [...(sections.length < 1 ? lead : []), el] })
        lead = []
      } else if (sections.length < 1) {
        lead.push(el)
      } else {
        sections.at(-1).elements.push(el)
      }
    }

    const icons = splitList(this.icons)
    const captions = splitList(this.captions)
    const statuses = splitList(this.statuses)
    this._sections = sections.map((section, index) => {
      // -> The panel pads itself; content margins at its edges would only add a gap
      section.elements[0].style.setProperty('margin-top', '0')
      section.elements.at(-1).style.setProperty('margin-bottom', '0')
      return {
        ...section,
        label: section.heading.textContent.trim() || `Section ${index + 1}`,
        icon: icons[index] || '',
        caption: captions[index] || '',
        status: STATUSES.has(statuses[index]) ? statuses[index] : '',
        svg: ''
      }
    })
    if (this.active >= this._sections.length) {
      this.active = 0
    }
    this._showActive()
    this._loadIcons()
  }

  async _loadIcons() {
    for (const section of this._sections.filter((s) => s.icon)) {
      section.svg = await fetchIcon(section.icon)
      this.requestUpdate()
    }
  }

  /** Hide every element outside the open section — or none, while the page is being printed. */
  _showActive() {
    this._sections.forEach(({ elements }, index) => {
      const shown = this._printing || index === this.active
      for (const el of elements) {
        if (shown) {
          el.style.removeProperty('display')
        } else {
          el.style.setProperty('display', 'none')
        }
      }
    })
  }

  /**
   * Keep the block on screen when a heading inside it is scrolled to: on a phone the list sits above
   * the panel, and a heading's own margin knows nothing about it.
   */
  _applyScrollMargin() {
    const first = this._sections[this.active]?.elements[0]
    if (!first) {
      return
    }
    const above = Math.max(
      0,
      Math.round(first.getBoundingClientRect().top - this.getBoundingClientRect().top)
    )
    const margin = `${above + HEADING_CLEARANCE}px`
    for (const { elements } of this._sections) {
      for (const el of elements) {
        el.style.setProperty('scroll-margin-top', margin)
      }
    }
  }

  _select(index) {
    this.active = index
  }

  _reveal(node) {
    const index = this._sections.findIndex(({ elements }) =>
      elements.some((el) => el.contains(node))
    )
    if (index >= 0 && index !== this.active) {
      this._select(index)
    }
  }

  _onReveal(event) {
    this._reveal(event.target)
  }

  _revealFromHash() {
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ''))
    const target = id ? document.getElementById(id) : null
    if (target) {
      this._reveal(target)
    }
  }

  /** Up and down walk the list — the rows are a single stop in the tab order. */
  _onKeydown(event) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step) {
      return
    }
    event.preventDefault()
    const next = (this.active + step + this._sections.length) % this._sections.length
    this._select(next)
    this.renderRoot.querySelectorAll('.item')[next]?.focus()
  }

  willUpdate(changed) {
    // -> The lists are read per section, so a change to one rebuilds the rows
    if (
      this.hasUpdated &&
      (changed.has('icons') || changed.has('captions') || changed.has('statuses'))
    ) {
      this._collectSections()
    }
  }

  updated(changed) {
    if (changed.has('active')) {
      this._showActive()
    }
    this._applyScrollMargin()
  }

  connectedCallback() {
    super.connectedCallback()
    this._collectSections()
    this._revealFromHash()
    window.addEventListener('hashchange', this._onHashChange)
    window.addEventListener('beforeprint', this._onBeforePrint)
    window.addEventListener('afterprint', this._onAfterPrint)
    this.addEventListener(REVEAL_EVENT, this._onReveal)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener('hashchange', this._onHashChange)
    window.removeEventListener('beforeprint', this._onBeforePrint)
    window.removeEventListener('afterprint', this._onAfterPrint)
    this.removeEventListener(REVEAL_EVENT, this._onReveal)
  }

  render() {
    if (this._sections.length < 1) {
      return html`<slot></slot>`
    }
    return html`
      <div class="sidenav">
        <div class="nav" role="tablist" aria-orientation="vertical" @keydown="${this._onKeydown}">
          ${this._sections.map(
            (section, index) => html`
              <button
                type="button"
                role="tab"
                class="item ${index === this.active ? 'is-active' : ''}"
                aria-selected="${index === this.active}"
                tabindex="${index === this.active ? 0 : -1}"
                @click="${() => this._select(index)}">
                ${section.svg ? unsafeSVG(section.svg) : null}
                <span class="text">
                  <span class="label">${section.label}</span>
                  ${section.caption ? html`<span class="caption">${section.caption}</span>` : null}
                </span>
                ${section.status ? html`<span class="light ${section.status}"></span>` : null}
              </button>
            `
          )}
        </div>
        <div class="panel" role="tabpanel"><slot></slot></div>
      </div>
    `
  }
}

window.customElements.define('block-sidenav', BlockSidenavElement)

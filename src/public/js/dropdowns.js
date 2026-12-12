(() => {
  const statusTones = {
    productStatus: { PROCESS: 'green', PAUSE: 'amber', DELETE: 'rose' },
    memberStatus: { ACTIVE: 'green', BLOCK: 'amber', DELETE: 'rose' },
    orderStatus: { PAUSE: 'amber', PROCESS: 'teal', FINISH: 'green', DELETE: 'rose' },
  }
  let openDropdown

  class FloraDropdown {
    constructor(select, id) {
      this.select = select
      this.activeIndex = -1
      this.search = ''
      this.root = document.createElement('div')
      this.root.className = 'flora-dropdown'
      this.trigger = document.createElement('button')
      this.trigger.type = 'button'
      this.trigger.className = 'flora-dropdown__trigger'
      this.trigger.id = `${id}-trigger`
      this.trigger.setAttribute('role', 'combobox')
      this.trigger.setAttribute('aria-haspopup', 'listbox')
      this.trigger.setAttribute('aria-expanded', 'false')
      this.trigger.setAttribute('aria-controls', `${id}-options`)
      this.label = document.createElement('span')
      this.trigger.append(this.label)
      this.menu = document.createElement('ul')
      this.menu.className = 'flora-dropdown__menu'
      this.menu.id = `${id}-options`
      this.menu.hidden = true
      this.menu.setAttribute('role', 'listbox')
      this.error = document.createElement('p')
      this.error.id = `${id}-error`
      this.error.className = 'flora-dropdown__error'
      this.error.setAttribute('role', 'alert')
      this.error.hidden = true

      const labels = Array.from(select.labels || [], (label, index) => {
        label.id ||= `${id}-label-${index}`
        if (label.htmlFor === select.id) label.htmlFor = this.trigger.id
        return label.id
      })
      const labelledBy = select.getAttribute('aria-labelledby') || labels.join(' ')
      const ariaLabel = select.getAttribute('aria-label')
      for (const control of [this.trigger, this.menu]) {
        if (labelledBy) control.setAttribute('aria-labelledby', labelledBy)
        else if (ariaLabel) control.setAttribute('aria-label', ariaLabel)
      }
      this.description = select.getAttribute('aria-describedby') || ''
      if (this.description) this.trigger.setAttribute('aria-describedby', this.description)

      const tones = statusTones[select.name] || {}
      this.items = Array.from(select.options, (option, index) => {
        const item = document.createElement('li')
        item.className = 'flora-dropdown__option'
        item.id = `${id}-option-${index}`
        item.dataset.index = String(index)
        item.dataset.tone = tones[option.value] || 'neutral'
        item.textContent = option.label
        item.setAttribute('role', 'option')
        return item
      })
      this.menu.append(...this.items)
      select.before(this.root)
      this.root.append(select, this.trigger, this.error, this.menu)
      select.classList.add('flora-dropdown__native')
      select.tabIndex = -1
      select.setAttribute('aria-hidden', 'true')
      this.sync()

      select.addEventListener('focus', () => this.trigger.focus())
      select.addEventListener('input', () => this.sync())
      select.addEventListener('change', () => this.sync())
      select.addEventListener('invalid', event => this.showError(event))
      select.form?.addEventListener('reset', () => setTimeout(() => this.sync(), 0))
      new MutationObserver(() => this.sync()).observe(select, {
        attributes: true, subtree: true, attributeFilter: ['disabled', 'required', 'selected'],
      })

      this.trigger.addEventListener('click', () => {
        if (openDropdown === this) this.close()
        else this.open()
      })
      this.trigger.addEventListener('keydown', event => this.onKey(event))
      this.menu.addEventListener('mousedown', event => {
        if (event.target.closest('[role="option"]')) event.preventDefault()
      })
      this.menu.addEventListener('click', event => {
        const item = event.target.closest('[role="option"]')
        if (item) this.choose(Number(item.dataset.index))
      })
      this.menu.addEventListener('pointermove', event => {
        const item = event.target.closest('[role="option"]')
        if (event.pointerType === 'mouse' && item && item.getAttribute('aria-disabled') === 'false') {
          this.activate(Number(item.dataset.index), false)
        }
      })
    }

    sync() {
      const { selectedIndex, required } = this.select
      const disabled = this.select.matches(':disabled')
      this.label.textContent = this.select.options[selectedIndex]?.label || ''
      this.root.dataset.tone = this.items[selectedIndex]?.dataset.tone || 'neutral'
      this.trigger.tabIndex = disabled ? -1 : 0
      this.trigger.setAttribute('aria-disabled', String(disabled))
      this.trigger.setAttribute('aria-required', String(required))
      this.items.forEach((item, index) => {
        const option = this.select.options[index]
        item.setAttribute('aria-selected', String(index === selectedIndex))
        item.setAttribute('aria-disabled', String(option.disabled || Boolean(option.closest('optgroup:disabled'))))
      })
      if (disabled && openDropdown === this) this.close()
      if (this.select.validity.valid) {
        this.trigger.removeAttribute('aria-invalid')
        if (this.description) this.trigger.setAttribute('aria-describedby', this.description)
        else this.trigger.removeAttribute('aria-describedby')
        this.error.hidden = true
      }
    }

    showError(event) {
      event.preventDefault()
      this.error.hidden = false
      this.error.textContent = this.select.validationMessage
      this.trigger.setAttribute('aria-invalid', 'true')
      this.trigger.setAttribute('aria-describedby', `${this.description} ${this.error.id}`.trim())
      const firstInvalid = Array.from(this.select.form?.elements || [this.select])
        .find(control => control.willValidate && !control.validity.valid)
      if (firstInvalid === this.select) this.trigger.focus()
    }

    get enabledIndices() {
      return this.items.filter(item => item.getAttribute('aria-disabled') === 'false')
        .map(item => Number(item.dataset.index))
    }

    open() {
      if (this.select.matches(':disabled')) return
      this.sync()
      openDropdown?.close()
      openDropdown = this
      this.trigger.focus({ preventScroll: true })
      this.trigger.setAttribute('aria-expanded', 'true')
      // Keep the menu outside scroll containers that can clip it.
      document.body.append(this.menu)
      this.menu.hidden = false
      this.position()
      const enabled = this.enabledIndices
      this.activate(enabled.includes(this.select.selectedIndex) ? this.select.selectedIndex : enabled[0])
    }

    close() {
      this.menu.hidden = true
      this.root.append(this.menu)
      this.trigger.setAttribute('aria-expanded', 'false')
      this.trigger.removeAttribute('aria-activedescendant')
      this.items[this.activeIndex]?.classList.remove('is-active')
      this.activeIndex = -1
      this.search = ''
      openDropdown = undefined
    }

    position() {
      const viewport = window.visualViewport
      const left = viewport?.offsetLeft || 0
      const top = viewport?.offsetTop || 0
      const width = viewport?.width || document.documentElement.clientWidth
      const height = viewport?.height || document.documentElement.clientHeight
      const rect = this.trigger.getBoundingClientRect()
      if (!rect.width || rect.bottom <= top || rect.top >= top + height) {
        this.close()
        return
      }
      const inset = 8
      const gap = 6
      const menuWidth = Math.max(0, Math.min(Math.max(rect.width, 168), width - inset * 2))
      this.menu.style.width = `${menuWidth}px`
      this.menu.style.left = `${Math.max(left + inset, Math.min(rect.left, left + width - menuWidth - inset))}px`
      const above = rect.top - top - inset - gap
      const below = top + height - rect.bottom - inset - gap
      const opensAbove = below < this.menu.scrollHeight + 2 && above > below
      this.menu.dataset.side = opensAbove ? 'above' : 'below'
      this.menu.style.maxHeight = `${Math.max(0, opensAbove ? above : below)}px`
      this.menu.style.top = `${opensAbove ? rect.top - gap - this.menu.offsetHeight : rect.bottom + gap}px`
    }

    activate(index, scroll = true) {
      const item = this.items[index]
      if (!item || openDropdown !== this || this.activeIndex === index) return
      this.items[this.activeIndex]?.classList.remove('is-active')
      this.activeIndex = index
      item.classList.add('is-active')
      this.trigger.setAttribute('aria-activedescendant', item.id)
      if (scroll) {
        const menu = this.menu.getBoundingClientRect()
        const option = item.getBoundingClientRect()
        if (option.top < menu.top) this.menu.scrollTop -= menu.top - option.top + 5
        if (option.bottom > menu.bottom) this.menu.scrollTop += option.bottom - menu.bottom + 5
      }
    }

    choose(index) {
      if (this.select.matches(':disabled') || !this.enabledIndices.includes(index)) return
      this.close()
      if (this.select.selectedIndex === index) return
      this.select.selectedIndex = index
      this.select.dispatchEvent(new Event('input', { bubbles: true }))
      this.select.dispatchEvent(new Event('change', { bubbles: true }))
    }

    onKey(event) {
      if (this.select.matches(':disabled')) return
      const { key } = event
      const isOpen = openDropdown === this
      if (key === 'Tab' || key === 'Escape') {
        if (isOpen) {
          if (key === 'Escape') event.preventDefault()
          this.close()
        }
        return
      }
      if (key === 'Enter' || key === ' ') {
        event.preventDefault()
        if (isOpen) this.choose(this.activeIndex)
        else this.open()
        return
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
        event.preventDefault()
        if (!isOpen) this.open()
        const enabled = this.enabledIndices
        if (key === 'Home') this.activate(enabled[0])
        else if (key === 'End') this.activate(enabled.at(-1))
        else if (isOpen) {
          const step = key === 'ArrowDown' ? 1 : -1
          this.activate(enabled[enabled.indexOf(this.activeIndex) + step])
        }
        return
      }
      if (key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      if (!isOpen) this.open()
      const letter = key.toLocaleLowerCase()
      const repeat = this.search === letter
      this.search = event.timeStamp - this.lastTyped < 650 && !repeat ? this.search + letter : letter
      this.lastTyped = event.timeStamp
      const enabled = this.enabledIndices
      const start = enabled.indexOf(this.activeIndex) + (this.search.length === 1 ? 1 : 0)
      const match = [...enabled.slice(start), ...enabled.slice(0, start)].find(index =>
        this.items[index].textContent.toLocaleLowerCase().startsWith(this.search))
      this.activate(match)
    }

    contains(target) { return this.root.contains(target) || this.menu.contains(target) }
  }

  const selects = document.querySelectorAll('.admin-page select:not([multiple]):not([size])')
  if (!selects.length) return
  selects.forEach((select, index) => new FloraDropdown(select, `flora-select-${index}`))

  const dismissOutside = event => {
    if (openDropdown && !openDropdown.contains(event.target)) openDropdown.close()
  }
  document.addEventListener('pointerdown', dismissOutside)
  document.addEventListener('focusin', dismissOutside)
  window.addEventListener('resize', () => openDropdown?.position())
  window.addEventListener('scroll', event => {
    if (openDropdown && event.target !== openDropdown.menu) openDropdown.position()
  }, { capture: true, passive: true })
  window.visualViewport?.addEventListener('resize', () => openDropdown?.position())
  window.visualViewport?.addEventListener('scroll', () => openDropdown?.position())
})()

for (const form of document.querySelectorAll('form[data-confirm]')) {
  form.addEventListener('submit', event => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault()
  })
}

for (const toggle of document.querySelectorAll('[data-toggle-section]')) {
  const section = document.getElementById(toggle.dataset.toggleSection)
  const close = section.querySelector('[data-close-section]')
  const setExpanded = expanded => {
    section.hidden = !expanded
    toggle.setAttribute('aria-expanded', String(expanded))
    if (expanded) section.querySelector('[tabindex="-1"]').focus()
    else toggle.focus()
  }
  toggle.addEventListener('click', () => setExpanded(section.hidden))
  close.addEventListener('click', () => setExpanded(false))
}

for (const form of document.querySelectorAll('form[data-product-form]')) {
  const category = form.elements.namedItem('productCollection')
  const size = form.querySelector('[data-product-size]')
  const volume = form.querySelector('[data-product-volume]')
  const signature = form.elements.namedItem('isSignature')
  const signatureOrder = form.elements.namedItem('signatureOrder')
  const updateFields = () => {
    const isVase = category.value === 'DRINK'
    if (size) {
      size.hidden = isVase
      size.querySelector('select').disabled = isVase
    }
    volume.hidden = !isVase
    volume.querySelector('select').disabled = !isVase
    if (signature && signatureOrder) {
      const eligible = category.value === 'DISH' || category.value === 'SALAD'
      signature.disabled = !eligible
      signatureOrder.disabled = !eligible || !signature.checked
    }
  }
  category.addEventListener('change', updateFields)
  signature?.addEventListener('change', updateFields)
  updateFields()
}

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
for (const input of document.querySelectorAll('input[data-image-preview]')) {
  const preview = document.getElementById(input.dataset.imagePreview)
  const maxFiles = Number(input.dataset.maxFiles || 1)
  let urls = []
  input.addEventListener('change', () => {
    for (const url of urls) URL.revokeObjectURL(url)
    urls = []
    preview.replaceChildren()
    input.setCustomValidity('')
    const files = Array.from(input.files)
    if (files.length > maxFiles) {
      input.setCustomValidity(`Select up to ${maxFiles} images.`)
    } else if (files.some(file => !imageTypes.has(file.type) || file.size > 5 * 1024 * 1024)) {
      input.setCustomValidity('Choose JPG, PNG, or WebP images up to 5 MB each.')
    }
    if (!input.validity.valid && files.length) {
      input.reportValidity()
      return
    }
    for (const file of files) {
      const url = URL.createObjectURL(file)
      urls.push(url)
      const image = document.createElement('img')
      image.src = url
      image.alt = ''
      preview.append(image)
    }
  })
}

for (const form of document.querySelectorAll('form[data-match-passwords]')) {
  const password = form.elements.namedItem('memberPassword')
  const confirmation = form.elements.namedItem('confirmPassword')
  form.addEventListener('input', () => {
    confirmation.setCustomValidity(confirmation.value && password.value !== confirmation.value ? 'Passwords must match.' : '')
  })
}

const feedback = document.querySelector('[data-feedback]')
for (const select of document.querySelectorAll('select[data-status-endpoint]')) {
  let saved = select.value
  select.addEventListener('change', async () => {
    const value = select.value
    const body = { [select.name]: value }
    if (select.dataset.memberId) body._id = select.dataset.memberId
    select.disabled = true
    try {
      const response = await fetch(select.dataset.statusEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.data) throw new Error(result?.message || 'The status could not be updated.')
      saved = value
      feedback.dataset.error = 'false'
      feedback.textContent = 'Status updated.'
    } catch (error) {
      select.value = saved
      feedback.dataset.error = 'true'
      feedback.textContent = error.message
    } finally {
      select.disabled = false
    }
  })
}

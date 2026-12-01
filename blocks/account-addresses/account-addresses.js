import {
  createAccountAddressId,
  formatAccountAddress,
  getAccountAddresses,
  getAccountProfile,
  saveAccountAddresses,
} from '../../scripts/account.js';

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function createField(labelText, name, value, options = {}) {
  const label = document.createElement('label');
  label.className = 'account-address-field';
  const caption = document.createElement('span');
  caption.textContent = labelText;
  const input = document.createElement('input');
  input.name = name;
  input.type = options.type || 'text';
  input.value = value || '';
  input.required = Boolean(options.required);
  if (options.autocomplete) input.autocomplete = options.autocomplete;
  if (options.maxLength) input.maxLength = options.maxLength;
  label.append(caption, input);
  return label;
}

function createButton(label, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

export default function decorate(block) {
  let editingId = null;
  let messageText = '';
  let messageRole = 'status';

  function render() {
    const addresses = getAccountAddresses();
    const profile = getAccountProfile();
    const editorIsOpen = editingId !== null;
    const editingAddress = addresses.find((address) => address.id === editingId);
    block.replaceChildren();
    block.id = 'account-addresses';

    addText(block, 'h2', 'account-addresses-title', 'Saved addresses');
    addText(
      block,
      'p',
      'account-addresses-intro',
      'Addresses are stored only in this browser and can be selected at checkout.',
    );

    const addButton = createButton('ADD A NEW ADDRESS', 'account-addresses-add', () => {
      editingId = 'new';
      messageText = '';
      render();
    });
    block.append(addButton);

    const list = document.createElement('div');
    list.className = 'account-addresses-list';
    if (!addresses.length) {
      addText(
        list,
        'p',
        'account-addresses-empty',
        'No saved addresses yet. Add one before placing an order.',
      );
    } else {
      addresses.forEach((address) => {
        const card = document.createElement('article');
        card.className = 'account-address-card';
        const header = document.createElement('div');
        header.className = 'account-address-card-header';
        addText(header, 'h3', 'account-address-label', `${address.label} · ${address.fullName}`);
        if (address.isDefault) {
          addText(header, 'span', 'account-address-default', 'DEFAULT');
        }
        card.append(header);

        const postalAddress = addText(
          card,
          'address',
          'account-address-lines',
          formatAccountAddress(address),
        );
        postalAddress.className = 'account-address-lines';
        addText(card, 'p', 'account-address-phone', address.phone);

        const actions = document.createElement('div');
        actions.className = 'account-address-actions';
        const editButton = createButton('EDIT', 'account-address-edit', () => {
          editingId = address.id;
          messageText = '';
          render();
        });
        editButton.setAttribute('aria-label', `Edit ${address.label} address`);
        actions.append(editButton);
        if (!address.isDefault) {
          const defaultButton = createButton('SET AS DEFAULT', 'account-address-set-default', () => {
            const updated = addresses.map((item) => ({
              ...item,
              isDefault: item.id === address.id,
            }));
            try {
              saveAccountAddresses(updated);
              messageText = 'Default address updated.';
              messageRole = 'status';
              render();
            } catch (error) {
              // eslint-disable-next-line no-console
              console.error('Unable to update the default address', error);
              messageText = 'The default address could not be updated. Please try again.';
              messageRole = 'alert';
              render();
            }
          });
          defaultButton.setAttribute('aria-label', `Set ${address.label} address as default`);
          actions.append(defaultButton);
        }
        const removeButton = createButton('REMOVE', 'account-address-remove', () => {
          const remaining = addresses.filter((item) => item.id !== address.id);
          if (address.isDefault && remaining.length) remaining[0].isDefault = true;
          try {
            saveAccountAddresses(remaining);
            messageText = 'Address removed.';
            messageRole = 'status';
            render();
          } catch (error) {
            // eslint-disable-next-line no-console
            console.error('Unable to remove the address', error);
            messageText = 'The address could not be removed. Please try again.';
            messageRole = 'alert';
            render();
          }
        });
        removeButton.setAttribute('aria-label', `Remove ${address.label} address`);
        actions.append(removeButton);
        card.append(actions);
        list.append(card);
      });
    }
    block.append(list);

    if (editorIsOpen) {
      const form = document.createElement('form');
      form.className = 'account-address-form';
      addText(
        form,
        'h3',
        'account-address-form-title',
        editingAddress ? 'Edit address' : 'Add a new address',
      );

      const label = document.createElement('label');
      label.className = 'account-address-field';
      const labelCaption = document.createElement('span');
      labelCaption.textContent = 'Address type';
      const labelSelect = document.createElement('select');
      labelSelect.name = 'label';
      ['Home', 'Work', 'Other'].forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        labelSelect.append(option);
      });
      labelSelect.value = editingAddress ? editingAddress.label : 'Home';
      label.append(labelCaption, labelSelect);

      const fields = document.createElement('div');
      fields.className = 'account-address-fields';
      fields.append(
        createField('Full name', 'fullName', editingAddress?.fullName || profile.name, {
          required: true,
          autocomplete: 'name',
        }),
        createField('Phone number', 'phone', editingAddress?.phone || profile.phone, {
          type: 'tel',
          required: true,
          autocomplete: 'tel',
        }),
        createField('Address line 1', 'addressLine1', editingAddress?.addressLine1, {
          required: true,
          autocomplete: 'address-line1',
        }),
        createField('Address line 2 (optional)', 'addressLine2', editingAddress?.addressLine2, {
          autocomplete: 'address-line2',
        }),
        createField('City', 'city', editingAddress?.city, {
          required: true,
          autocomplete: 'address-level2',
        }),
        createField('State / region', 'state', editingAddress?.state, {
          required: true,
          autocomplete: 'address-level1',
        }),
        createField('Postal code', 'postalCode', editingAddress?.postalCode, {
          required: true,
          autocomplete: 'postal-code',
          maxLength: 12,
        }),
      );
      form.append(label, fields);

      const defaultLabel = document.createElement('label');
      defaultLabel.className = 'account-address-default-toggle';
      const defaultCheckbox = document.createElement('input');
      defaultCheckbox.name = 'isDefault';
      defaultCheckbox.type = 'checkbox';
      defaultCheckbox.checked = editingAddress
        ? editingAddress.isDefault
        : addresses.length === 0;
      const defaultCaption = document.createElement('span');
      defaultCaption.textContent = 'Set as default address';
      defaultLabel.append(defaultCheckbox, defaultCaption);
      form.append(defaultLabel);

      const actions = document.createElement('div');
      actions.className = 'account-address-form-actions';
      const saveButton = document.createElement('button');
      saveButton.type = 'submit';
      saveButton.className = 'account-address-save';
      saveButton.textContent = 'SAVE ADDRESS';
      actions.append(saveButton);
      actions.append(createButton('CANCEL', 'account-address-cancel', () => {
        editingId = null;
        messageText = '';
        render();
      }));
      form.append(actions);

      const formMessage = addText(form, 'p', 'account-address-message', messageText);
      formMessage.setAttribute('role', messageRole);
      formMessage.setAttribute('aria-live', 'polite');
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(form);
        const address = {
          id: editingAddress ? editingAddress.id : createAccountAddressId(),
          label: String(data.get('label') || 'Home'),
          fullName: String(data.get('fullName') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
          addressLine1: String(data.get('addressLine1') || '').trim(),
          addressLine2: String(data.get('addressLine2') || '').trim(),
          city: String(data.get('city') || '').trim(),
          state: String(data.get('state') || '').trim(),
          postalCode: String(data.get('postalCode') || '').trim(),
          isDefault: defaultCheckbox.checked || addresses.length === 0,
        };
        const savedAddresses = editingAddress
          ? addresses.map((item) => (item.id === address.id ? address : item))
          : [...addresses, address];
        if (address.isDefault) {
          savedAddresses.forEach((item) => {
            item.isDefault = item.id === address.id;
          });
        }

        try {
          saveAccountAddresses(savedAddresses);
          editingId = null;
          messageText = 'Address saved.';
          messageRole = 'status';
          render();
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Unable to save the address', error);
          formMessage.setAttribute('role', 'alert');
          formMessage.textContent = 'The address could not be saved. Please try again.';
        }
      });
      block.append(form);
    }

    const message = addText(block, 'p', 'account-addresses-message', messageText);
    message.setAttribute('role', messageRole);
    message.setAttribute('aria-live', 'polite');
  }

  render();
}

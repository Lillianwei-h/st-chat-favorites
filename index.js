import { eventSource, event_types, saveSettingsDebounced } from '../../../../script.js';
import { extension_settings, getContext } from '../../../extensions.js';

const EXT_NAME = 'chat-favorites';

function getSettings() {
    if (!extension_settings[EXT_NAME]) {
        extension_settings[EXT_NAME] = { chats: {}, chatFiles: {}, msgEnabled: true, fileEnabled: true };
    }
    if (!extension_settings[EXT_NAME].chatFiles) {
        extension_settings[EXT_NAME].chatFiles = {};
    }
    if (extension_settings[EXT_NAME].msgEnabled === undefined) {
        extension_settings[EXT_NAME].msgEnabled = true;
    }
    if (extension_settings[EXT_NAME].fileEnabled === undefined) {
        extension_settings[EXT_NAME].fileEnabled = true;
    }
    return extension_settings[EXT_NAME];
}

function getChatKey() {
    const ctx = getContext();
    const chatId = ctx.chatId;
    const charId = ctx.characterId !== undefined ? ctx.characterId : ctx.groupId;
    if (chatId == null || charId == null) return null;
    return `${charId}_${chatId}`;
}

function getFavorites() {
    const key = getChatKey();
    if (!key) return [];
    const settings = getSettings();
    if (!settings.chats[key]) settings.chats[key] = [];
    return settings.chats[key];
}

function isFavorited(messageHash) {
    return getFavorites().some(f => f.hash === messageHash);
}

function messageHash(msg, idx) {
    const text = (msg.mes || '').slice(0, 100);
    return `${idx}_${msg.name}_${text.length}_${text.slice(0, 20)}`;
}

function toggleFavorite(messageIdx) {
    const ctx = getContext();
    const msg = ctx.chat[messageIdx];
    if (!msg) return;

    const hash = messageHash(msg, messageIdx);
    const favs = getFavorites();
    const existing = favs.findIndex(f => f.hash === hash);

    if (existing >= 0) {
        favs.splice(existing, 1);
    } else {
        const preview = (msg.mes || '').replace(/[*_`#~\[\]]/g, '').slice(0, 200);
        favs.push({
            hash: hash,
            messageIdx: messageIdx,
            name: msg.name || 'Unknown',
            is_user: !!msg.is_user,
            preview: preview,
            timestamp: Date.now(),
        });
    }

    ctx.saveSettingsDebounced();
    updateFavButton(messageIdx);
    if ($('#favorites-panel').hasClass('open')) renderFavoritesList();
}

function updateFavButton(messageIdx) {
    const mesEl = document.querySelector(`#chat .mes[mesid="${messageIdx}"]`);
    if (!mesEl) return;

    const ctx = getContext();
    const msg = ctx.chat[messageIdx];
    if (!msg) return;

    const hash = messageHash(msg, messageIdx);
    const btn = mesEl.querySelector('.mes_favorite');
    if (!btn) return;

    btn.classList.toggle('favorited', isFavorited(hash));
}

function addFavButton(messageIdx) {
    const mesEl = document.querySelector(`#chat .mes[mesid="${messageIdx}"]`);
    if (!mesEl) return;
    if (!getSettings().msgEnabled) {
        $(mesEl).find('.mes_favorite').remove();
        return;
    }
    if (mesEl.querySelector('.mes_favorite')) return;

    const buttonsEl = mesEl.querySelector('.mes_buttons');
    if (!buttonsEl) return;

    const btn = document.createElement('div');
    btn.className = 'mes_button mes_favorite fa-solid fa-star';
    btn.title = 'Favorite';
    buttonsEl.prepend(btn);

    const ctx = getContext();
    const msg = ctx.chat[messageIdx];
    if (msg) {
        const hash = messageHash(msg, messageIdx);
        if (isFavorited(hash)) btn.classList.add('favorited');
    }
}

function addButtonsToAll() {
    document.querySelectorAll('#chat .mes').forEach(mesEl => {
        const idx = parseInt(mesEl.getAttribute('mesid'), 10);
        if (!isNaN(idx)) addFavButton(idx);
    });
}

function scrollToMessage(messageIdx) {
    const mesEl = document.querySelector(`#chat .mes[mesid="${messageIdx}"]`);
    if (mesEl) {
        mesEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        mesEl.classList.add('flash');
        setTimeout(() => mesEl.classList.remove('flash'), 1500);
    }
}

function renderFavoritesList() {
    const list = document.getElementById('favorites-list');
    if (!list) return;

    const favs = getFavorites();
    if (favs.length === 0) {
        list.innerHTML = '<div class="fav-empty">No favorites yet.<br>Click the star on any message to add it.</div>';
        return;
    }

    const sorted = [...favs].sort((a, b) => a.messageIdx - b.messageIdx);
    list.innerHTML = '';

    for (const fav of sorted) {
        const item = document.createElement('div');
        item.className = 'fav-item';
        item.dataset.mesid = fav.messageIdx;

        const header = document.createElement('div');
        header.className = 'fav-item-header';

        const name = document.createElement('span');
        name.className = 'fav-item-name';
        name.textContent = `#${fav.messageIdx} ${fav.name}`;

        const removeBtn = document.createElement('span');
        removeBtn.className = 'fav-item-remove fa-solid fa-xmark';
        removeBtn.title = 'Remove';
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavorite(fav.messageIdx);
        });

        header.appendChild(name);
        header.appendChild(removeBtn);

        const preview = document.createElement('div');
        preview.className = 'fav-item-preview';
        preview.textContent = fav.preview;

        item.appendChild(header);
        item.appendChild(preview);

        item.addEventListener('click', () => {
            scrollToMessage(fav.messageIdx);
        });

        list.appendChild(item);
    }
}

function createPanel() {
    if (document.getElementById('favorites-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'favorites-panel';
    panel.innerHTML = `
        <div id="favorites-panel-header">
            <span><i class="fa-solid fa-star" style="color:#e8a33d;margin-right:6px"></i>Favorites</span>
            <span id="favorites-panel-close" class="fa-solid fa-xmark"></span>
        </div>
        <div id="favorites-list"></div>
    `;
    document.body.appendChild(panel);

    document.getElementById('favorites-panel-close').addEventListener('click', () => {
        panel.classList.remove('open');
    });
}

function createMenuButton() {
    const extensionsMenu = document.getElementById('extensionsMenu');
    if (!extensionsMenu) return;

    if (document.getElementById('favorites-menu-btn')) return;

    const btn = document.createElement('div');
    btn.id = 'favorites-menu-btn';
    btn.className = 'list-group-item flex-container flexGap5';
    btn.innerHTML = '<div class="fa-solid fa-star extensionsMenuExtensionButton"></div>Favorites';
    btn.addEventListener('click', () => {
        const panel = document.getElementById('favorites-panel');
        panel.classList.toggle('open');
        if (panel.classList.contains('open')) renderFavoritesList();
    });

    extensionsMenu.appendChild(btn);
}

function updateMenuButtonVisibility() {
    const show = getSettings().msgEnabled;
    $('#favorites-menu-btn').toggle(show);
    if (!show) $('#favorites-panel').removeClass('open');
}

function removeAllMsgStars() {
    $('.mes_favorite').remove();
}

function removeAllFileStars() {
    $('.chat-file-fav').remove();
    $('#chat_fav_filter').remove();
    chatFileFilterActive = false;
    $('#select_chat_div .select_chat_block_wrapper').show();
}

// ── Chat File Favorites ──

function getCharKey() {
    const ctx = getContext();
    const charId = ctx.characterId !== undefined ? ctx.characterId : ctx.groupId;
    return charId != null ? String(charId) : null;
}

function getFavChatFiles() {
    const key = getCharKey();
    if (!key) return [];
    const settings = getSettings();
    if (!settings.chatFiles[key]) settings.chatFiles[key] = [];
    return settings.chatFiles[key];
}

function isChatFileFav(fileName) {
    return getFavChatFiles().includes(fileName);
}

function toggleChatFileFav(fileName) {
    const key = getCharKey();
    if (!key) return;
    const settings = getSettings();
    if (!settings.chatFiles[key]) settings.chatFiles[key] = [];
    const list = settings.chatFiles[key];
    const idx = list.indexOf(fileName);
    if (idx >= 0) {
        list.splice(idx, 1);
    } else {
        list.push(fileName);
    }
    getContext().saveSettingsDebounced();
}

let chatFileFilterActive = false;

function injectChatFileStars() {
    if (!getSettings().fileEnabled) {
        $('.chat-file-fav').remove();
        return;
    }
    $('#select_chat_div .select_chat_block_wrapper').each(function () {
        const wrapper = $(this);
        if (wrapper.find('.chat-file-fav').length > 0) return;

        const fileName = wrapper.find('.select_chat_block').attr('file_name');
        if (!fileName) return;

        const actions = wrapper.find('.select_chat_actions');
        if (!actions.length) return;

        const star = $('<div>')
            .addClass('chat-file-fav fa-solid fa-star')
            .attr('title', 'Favorite chat')
            .toggleClass('favorited', isChatFileFav(fileName));

        actions.prepend(star);
    });
}

function applyChatFileFilter() {
    if (!chatFileFilterActive) {
        $('#select_chat_div .select_chat_block_wrapper').show();
        return;
    }
    const favFiles = getFavChatFiles();
    $('#select_chat_div .select_chat_block_wrapper').each(function () {
        const fileName = $(this).find('.select_chat_block').attr('file_name');
        $(this).toggle(favFiles.includes(fileName));
    });
}

function injectFilterButton() {
    if (!getSettings().fileEnabled) {
        $('#chat_fav_filter').remove();
        return;
    }
    if ($('#chat_fav_filter').length > 0) return;

    const filterBtn = $('<div>')
        .attr('id', 'chat_fav_filter')
        .addClass('fa-solid fa-star')
        .attr('title', 'Show favorites only')
        .toggleClass('active', chatFileFilterActive);

    const searchInput = $('#select_chat_search');
    if (searchInput.length) {
        searchInput.before(filterBtn);
    }
}

function observeChatPopup() {
    const target = document.getElementById('select_chat_div');
    if (!target) return;

    const observer = new MutationObserver(() => {
        injectFilterButton();
        injectChatFileStars();
        applyChatFileFilter();
    });
    observer.observe(target, { childList: true });
}

export async function init() {
    const settings = getSettings();

    // Settings panel
    const settingsHtml = $(`
        <div class="chat-favorites-settings">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b>Chat Favorites</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <label class="checkbox_label" for="chat_fav_msg_enabled">
                        <input type="checkbox" id="chat_fav_msg_enabled">
                        <small>Message favorites</small>
                    </label>
                    <label class="checkbox_label" for="chat_fav_file_enabled">
                        <input type="checkbox" id="chat_fav_file_enabled">
                        <small>Chat file favorites</small>
                    </label>
                </div>
            </div>
        </div>
    `);
    $('#extensions_settings2').append(settingsHtml);

    $('#chat_fav_msg_enabled').prop('checked', settings.msgEnabled).on('change', function () {
        settings.msgEnabled = $(this).prop('checked');
        saveSettingsDebounced();
        updateMenuButtonVisibility();
        if (settings.msgEnabled) {
            addButtonsToAll();
        } else {
            removeAllMsgStars();
        }
    });

    $('#chat_fav_file_enabled').prop('checked', settings.fileEnabled).on('change', function () {
        settings.fileEnabled = $(this).prop('checked');
        saveSettingsDebounced();
        if (!settings.fileEnabled) {
            removeAllFileStars();
        }
    });

    createPanel();
    createMenuButton();
    updateMenuButtonVisibility();

    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, (messageId) => addFavButton(messageId));
    eventSource.on(event_types.USER_MESSAGE_RENDERED, (messageId) => addFavButton(messageId));
    eventSource.on(event_types.CHAT_CHANGED, () => setTimeout(addButtonsToAll, 500));

    $(document).on('click', '.mes_favorite', function (e) {
        e.stopPropagation();
        const mesEl = $(this).closest('.mes');
        const idx = parseInt(mesEl.attr('mesid'), 10);
        if (!isNaN(idx)) toggleFavorite(idx);
    });

    addButtonsToAll();

    // Chat file favorites
    observeChatPopup();

    $(document).on('click', '.chat-file-fav', function (e) {
        e.stopPropagation();
        const wrapper = $(this).closest('.select_chat_block_wrapper');
        const fileName = wrapper.find('.select_chat_block').attr('file_name');
        if (!fileName) return;
        toggleChatFileFav(fileName);
        $(this).toggleClass('favorited', isChatFileFav(fileName));
        applyChatFileFilter();
    });

    $(document).on('click', '#chat_fav_filter', function (e) {
        e.stopPropagation();
        chatFileFilterActive = !chatFileFilterActive;
        $(this).toggleClass('active', chatFileFilterActive);
        applyChatFileFilter();
    });

}

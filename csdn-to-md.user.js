// ==UserScript==
// @name         CSDN博客转Markdown
// @namespace    http://tampermonkey.net/
// @version      1.1.0
// @description  将CSDN博客文章转换为Markdown格式并下载到本地
// @author       You
// @match        https://blog.csdn.net/*/article/details/*
// @match        https://*.csdn.net/*/article/details/*
// @grant        GM_addStyle
// @grant        GM_download
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    console.log('[CSDN to Markdown] 脚本开始加载...');

    // HTML 转 Markdown 转换器
    class HtmlToMarkdown {
        constructor() {
            this.markdown = '';
        }

        convert(element) {
            this.markdown = '';
            this.processNode(element);
            return this.markdown.trim();
        }

        processNode(node) {
            if (!node) return;

            switch (node.nodeType) {
                case Node.TEXT_NODE:
                    this.markdown += this.escapeText(node.textContent);
                    break;
                case Node.ELEMENT_NODE:
                    this.processElement(node);
                    break;
            }
        }

        processElement(element) {
            const tagName = element.tagName.toLowerCase();

            switch (tagName) {
                case 'h1':
                    this.markdown += '\n\n# ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'h2':
                    this.markdown += '\n\n## ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'h3':
                    this.markdown += '\n\n### ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'h4':
                    this.markdown += '\n\n#### ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'h5':
                    this.markdown += '\n\n##### ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'h6':
                    this.markdown += '\n\n###### ';
                    this.processChildren(element);
                    this.markdown += '\n';
                    break;
                case 'p':
                    // 检查是否在列表项中，如果在则不添加额外换行
                    const parentTag = element.parentElement ? element.parentElement.tagName.toLowerCase() : '';
                    if (parentTag === 'li') {
                        this.processChildren(element);
                    } else {
                        this.markdown += '\n\n';
                        this.processChildren(element);
                        this.markdown += '\n';
                    }
                    break;
                case 'br':
                    this.markdown += '\n';
                    break;
                case 'hr':
                    this.markdown += '\n\n---\n';
                    break;
                case 'strong':
                case 'b':
                    this.markdown += '**';
                    this.processChildren(element);
                    this.markdown += '**';
                    break;
                case 'em':
                case 'i':
                    this.markdown += '*';
                    this.processChildren(element);
                    this.markdown += '*';
                    break;
                case 'del':
                case 's':
                    this.markdown += '~~';
                    this.processChildren(element);
                    this.markdown += '~~';
                    break;
                case 'code':
                    // 检查是否是真正的代码元素（有实际的代码内容，不是样式类）
                    const codeText = element.textContent.trim();
                    if (!codeText) {
                        break; // 跳过空 code 标签
                    }
                    if (element.parentElement && element.parentElement.tagName.toLowerCase() === 'pre') {
                        this.processChildren(element);
                    } else {
                        this.markdown += '`';
                        this.processChildren(element);
                        this.markdown += '`';
                    }
                    break;
                case 'pre':
                    const preCodeElement = element.querySelector('code');
                    if (preCodeElement && preCodeElement.textContent.trim()) {
                        const lang = this.detectLanguage(preCodeElement);
                        this.markdown += '\n\n```' + lang + '\n';
                        this.markdown += this.getCodeContent(preCodeElement);
                        this.markdown += '\n```\n';
                    } else if (element.textContent.trim()) {
                        // 只有真正有内容的 pre 才处理为代码块
                        this.markdown += '\n\n```\n';
                        this.processChildren(element);
                        this.markdown += '\n```\n';
                    }
                    break;
                case 'a':
                    const href = element.getAttribute('href') || '';
                    const text = element.textContent || '';
                    const name = element.getAttribute('name');
                    // 如果是锚点（只有name属性，没有href或href为空），则跳过
                    if (name && !href) {
                        break;
                    }
                    // 如果文本为空，也跳过（避免生成空链接）
                    if (!text.trim()) {
                        break;
                    }
                    this.markdown += '[' + text + '](' + href + ')';
                    break;
                case 'img':
                    const src = element.getAttribute('src') || '';
                    const alt = element.getAttribute('alt') || '';
                    this.markdown += '![' + alt + '](' + src + ')';
                    break;
                case 'ul':
                    // 只在最外层添加换行，嵌套列表由 processLiContent 处理
                    this.markdown += '\n';
                    this.processList(element, '- ');
                    this.markdown += '\n';
                    break;
                case 'ol':
                    // 检查是否是 CSDN 代码块的行号列表
                    if (element.classList && element.classList.contains('hljs-ln')) {
                        // 这是代码块的行号列表，跳过（由 pre 处理）
                        break;
                    }
                    // 只在最外层添加换行，嵌套列表由 processLiContent 处理
                    this.markdown += '\n';
                    this.processOrderedList(element);
                    this.markdown += '\n';
                    break;
                case 'li':
                    // 检查是否在代码块的行号列表中
                    const parentOl = element.parentElement;
                    if (parentOl && parentOl.tagName.toLowerCase() === 'ol' && 
                        parentOl.classList && parentOl.classList.contains('hljs-ln')) {
                        // 这是代码块的行号列表项，跳过（由 pre 处理）
                        break;
                    }
                    // li 的处理在 processList 中完成，这里不做处理
                    break;
                case 'blockquote':
                    this.markdown += '\n\n> ';
                    const content = this.getTextContent(element).replace(/\n/g, '\n> ');
                    this.markdown += content;
                    this.markdown += '\n';
                    break;
                case 'table':
                    this.processTable(element);
                    break;
                case 'div':
                    if (this.shouldSkipElement(element)) {
                        return;
                    }
                    this.processChildren(element);
                    break;
                case 'span':
                    // 跳过 CSDN 的特殊样式 span（如搜索关键词高亮、新词标记等）
                    if (this.shouldSkipSpan(element)) {
                        return;
                    }
                    this.processChildren(element);
                    break;
                case 'script':
                case 'style':
                case 'iframe':
                    // 跳过这些元素
                    break;
                default:
                    this.processChildren(element);
            }
        }

        processChildren(element) {
            for (const child of element.childNodes) {
                this.processNode(child);
            }
        }

        processList(element, prefix, indent = '') {
            for (const child of element.children) {
                if (child.tagName.toLowerCase() === 'li') {
                    this.markdown += '\n' + indent + prefix;
                    this.processLiContent(child, indent);
                }
            }
        }

        processLiContent(liElement, parentIndent = '') {
            const childIndent = parentIndent + '  ';
            
            for (const child of liElement.childNodes) {
                if (child.nodeType === Node.TEXT_NODE) {
                    const text = child.textContent.trim();
                    if (text) {
                        this.markdown += this.escapeText(text);
                    }
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    const tagName = child.tagName.toLowerCase();
                    
                    if (tagName === 'ul') {
                        this.processList(child, '- ', childIndent);
                    } else if (tagName === 'ol') {
                        this.processOrderedList(child, childIndent);
                    } else if (tagName === 'p') {
                        // p标签在li中直接处理内容
                        for (const pChild of child.childNodes) {
                            if (pChild.nodeType === Node.TEXT_NODE) {
                                const text = pChild.textContent.trim();
                                if (text) {
                                    this.markdown += this.escapeText(text);
                                }
                            } else if (pChild.nodeType === Node.ELEMENT_NODE) {
                                this.processElement(pChild);
                            }
                        }
                    } else {
                        this.processElement(child);
                    }
                }
            }
        }

        processOrderedList(element, indent = '') {
            let index = 1;
            for (const child of element.children) {
                if (child.tagName.toLowerCase() === 'li') {
                    this.markdown += '\n' + indent + index + '. ';
                    this.processLiContent(child, indent);
                    index++;
                }
            }
        }

        processTable(element) {
            const rows = element.querySelectorAll('tr');
            if (rows.length === 0) return;

            this.markdown += '\n\n';

            const headerRow = rows[0];
            const headers = headerRow.querySelectorAll('th, td');
            let headerLine = '|';
            let separatorLine = '|';

            for (const header of headers) {
                const text = header.textContent.trim();
                headerLine += ' ' + text + ' |';
                separatorLine += ' --- |';
            }

            this.markdown += headerLine + '\n';
            this.markdown += separatorLine + '\n';

            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                const cells = row.querySelectorAll('td, th');
                let rowLine = '|';
                for (const cell of cells) {
                    const text = cell.textContent.trim();
                    rowLine += ' ' + text + ' |';
                }
                this.markdown += rowLine + '\n';
            }

            this.markdown += '\n';
        }

        detectLanguage(codeElement) {
            const className = codeElement.className || '';
            const match = className.match(/language-(\w+)|lang-(\w+)|(python|javascript|js|java|cpp|c|csharp|go|rust|php|ruby|swift|kotlin|typescript|ts|html|css|sql|bash|shell|json|xml|yaml|markdown|md)/i);
            if (match) {
                return match[1] || match[2] || match[3] || '';
            }
            return '';
        }

        getCodeContent(codeElement) {
            // 检查是否是 CSDN 的代码块结构（包含 ol.hljs-ln）
            const olElement = codeElement.querySelector('ol.hljs-ln');
            if (olElement) {
                return this.getCSDNCodeContent(olElement);
            }
            
            // 普通代码块处理
            let content = '';
            for (const node of codeElement.childNodes) {
                if (node.nodeType === Node.TEXT_NODE) {
                    content += node.textContent;
                } else if (node.nodeType === Node.ELEMENT_NODE) {
                    content += node.textContent;
                }
            }
            return content.replace(/\n$/, '');
        }

        getCSDNCodeContent(olElement) {
            // 处理 CSDN 的代码块结构
            // 结构: ol.hljs-ln > li > div.hljs-ln-code > div.hljs-ln-line > 代码内容
            let lines = [];
            // 使用 children 而不是 :scope > li 以获得更好的兼容性
            const liElements = olElement.children;
            
            for (let i = 0; i < liElements.length; i++) {
                const li = liElements[i];
                if (li.tagName.toLowerCase() !== 'li') continue;
                
                // 查找代码行内容
                const codeDiv = li.querySelector('.hljs-ln-code');
                
                // 优先从 .hljs-ln-code 获取，因为它包含完整的代码行
                if (codeDiv) {
                    // 获取 .hljs-ln-code 下的 .hljs-ln-line 的文本
                    const codeLineDiv = codeDiv.querySelector('.hljs-ln-line');
                    if (codeLineDiv) {
                        lines.push(codeLineDiv.textContent);
                    } else {
                        lines.push(codeDiv.textContent);
                    }
                } else {
                    // 如果没有找到 .hljs-ln-code，尝试直接获取 li 的文本（排除行号）
                    // 克隆节点以避免修改原始 DOM
                    const liClone = li.cloneNode(true);
                    const lineNum = liClone.querySelector('.hljs-ln-numbers');
                    if (lineNum) {
                        lineNum.remove();
                    }
                    lines.push(liClone.textContent);
                }
            }
            
            return lines.join('\n');
        }

        getTextContent(element) {
            return element.textContent || '';
        }

        escapeText(text) {
            // 只转义 HTML 标签，不转义 Markdown 特殊字符（因为它们可能是格式的一部分）
            // 同时转义反引号，避免与 Markdown 代码标记冲突
            return text
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/`/g, '\\`');
        }

        shouldSkipElement(element) {
            const skipClasses = [
                'csdn-side-toolbar',
                'recommend-box',
                'blog_container_aside',
                'toolbar-advert',
                'programmers-day',
                'csdn-bbs',
                'tool-box',
                'hide-article-box',
                'article-bar-top',
                'article-bar-bottom',
                'recommend-item-box',
                'template-box',
                'blog-column-pay',
                'vip-mask'
            ];

            const skipIds = [
                'csdn-toolbar',
                'csdn-side-toolbar',
                'asideNewArticle',
                'asideHotArticle',
                'asideArchive',
                'asideCategory'
            ];

            for (const className of skipClasses) {
                if (element.classList && element.classList.contains(className)) {
                    return true;
                }
            }

            for (const id of skipIds) {
                if (element.id === id) {
                    return true;
                }
            }

            return false;
        }

        shouldSkipSpan(element) {
            // 跳过 CSDN 的特殊样式 span
            const skipClasses = [
                'words-blog-icon',  // 搜索关键词图标
                'new-words-blog',   // 新词标记
                'hl-git-1'          // 高亮标记
            ];

            for (const className of skipClasses) {
                if (element.classList && element.classList.contains(className)) {
                    return true;
                }
            }

            // 如果 span 只包含图标（i 标签）而没有实际文本内容，也跳过
            const textContent = element.textContent.trim();
            if (!textContent && element.querySelector('i, img')) {
                return true;
            }

            return false;
        }
    }

    // CSDN 博客提取器
    class CSDNExtractor {
        constructor() {
            this.converter = new HtmlToMarkdown();
        }

        extract() {
            const title = this.extractTitle();
            const author = this.extractAuthor();
            const date = this.extractDate();
            const content = this.extractContent();
            const tags = this.extractTags();
            const category = this.extractCategory();

            return {
                title,
                author,
                date,
                content,
                tags,
                category,
                url: window.location.href
            };
        }

        extractTitle() {
            const selectors = [
                'h1.title-article',
                'h1.article-title',
                '.article-title h1',
                'article h1',
                '.blog_container_aside + main h1',
                '#articleContent h1',
                'h1'
            ];

            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) {
                    return element.textContent.trim();
                }
            }

            return document.title.replace('_CSDN博客', '').trim();
        }

        extractAuthor() {
            const selectors = [
                '.follow-nickName',
                '.profile-intro-name-boxTop a',
                '.article-bar-top .follow-nickName',
                '.blog-avatar-box .name',
                '.user-info .name',
                '.article-info-box .article-bar-top a:first-child',
                '.up-name a',
                '.user-profile-name'
            ];

            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) {
                    return element.textContent.trim();
                }
            }

            const match = window.location.href.match(/csdn\.net\/([^\/]+)/);
            return match ? match[1] : '未知作者';
        }

        extractDate() {
            const selectors = [
                '.time',
                '.article-info-box .time',
                '.article-bar-top .time',
                '.article-info span.time',
                '.post-time',
                '.article-time',
                '.blog_container_aside .time',
                '.article-info .time'
            ];

            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) {
                    return element.textContent.trim();
                }
            }

            return new Date().toLocaleDateString();
        }

        extractContent() {
            const selectors = [
                '#content_views',
                '.article_content',
                '#article_content',
                '.blogpost-body',
                'article',
                '.markdown-body',
                '.blog-content-box',
                '#articleContent',
                '.article-info-box'
            ];

            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) {
                    const clone = element.cloneNode(true);
                    this.removeUnwantedElements(clone);
                    return this.converter.convert(clone);
                }
            }

            return '';
        }

        extractTags() {
            const tags = [];
            const selectors = [
                '.tags-box .tag-link',
                '.article-tags a',
                '.blog-tags a',
                '.tags a',
                '.tag-link'
            ];

            for (const selector of selectors) {
                const elements = document.querySelectorAll(selector);
                if (elements.length > 0) {
                    for (const element of elements) {
                        tags.push(element.textContent.trim());
                    }
                    break;
                }
            }

            return tags;
        }

        extractCategory() {
            const selectors = [
                '.article-type-img + span',
                '.blog_container_aside .category-list .selected a',
                '.article-category a',
                '.category-list .selected'
            ];

            for (const selector of selectors) {
                const element = document.querySelector(selector);
                if (element) {
                    return element.textContent.trim();
                }
            }

            return '';
        }

        removeUnwantedElements(element) {
            const unwantedSelectors = [
                '.csdn-side-toolbar',
                '.recommend-box',
                '.hide-article-box',
                '.article-bar-top',
                '.article-bar-bottom',
                '.toolbar-advert',
                '.programmers-day',
                '.csdn-bbs',
                '.tool-box',
                '.template-box',
                '.blog-column-pay',
                '.vip-mask',
                '.recommend-item-box',
                '.article-copyright',
                '.article-tags',
                '.tags-box',
                '.article-info-box',
                '.more-toolbox',
                '.reward-box',
                '.comment-box',
                '.recommend-tit',
                '.blog-footer-bottom',
                'script',
                'style',
                'iframe'
            ];

            for (const selector of unwantedSelectors) {
                const elements = element.querySelectorAll(selector);
                for (const el of elements) {
                    el.remove();
                }
            }
        }
    }

    // 下载器
    class Downloader {
        download(filename, content) {
            const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }
    }

    // UI 控制器
    class UIController {
        constructor(onDownload) {
            this.onDownload = onDownload;
            this.button = null;
            this.init();
        }

        init() {
            console.log('[CSDN to Markdown] UI 初始化开始');
            this.addStyles();
            this.createButton();
            console.log('[CSDN to Markdown] UI 初始化完成');
        }

        addStyles() {
            const styleId = 'csdn-md-styles';
            if (document.getElementById(styleId)) return;

            const style = document.createElement('style');
            style.id = styleId;
            style.textContent = `
                .csdn-md-download-btn {
                    position: fixed !important;
                    right: 20px !important;
                    bottom: 100px !important;
                    width: 56px !important;
                    height: 56px !important;
                    border-radius: 50% !important;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
                    color: white !important;
                    border: none !important;
                    cursor: pointer !important;
                    box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4) !important;
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    font-size: 14px !important;
                    font-weight: bold !important;
                    z-index: 2147483647 !important;
                    transition: all 0.3s ease !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-download-btn:hover {
                    transform: translateY(-3px) scale(1.05) !important;
                    box-shadow: 0 8px 25px rgba(102, 126, 234, 0.5) !important;
                }

                .csdn-md-download-btn:active {
                    transform: translateY(-1px) scale(0.98) !important;
                }

                .csdn-md-toast {
                    position: fixed !important;
                    top: 50% !important;
                    left: 50% !important;
                    transform: translate(-50%, -50%) !important;
                    background: rgba(0, 0, 0, 0.8) !important;
                    color: white !important;
                    padding: 16px 32px !important;
                    border-radius: 8px !important;
                    font-size: 14px !important;
                    z-index: 2147483647 !important;
                    opacity: 0;
                    transition: opacity 0.3s ease !important;
                    pointer-events: none !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-toast.show {
                    opacity: 1 !important;
                }

                .csdn-md-modal {
                    position: fixed !important;
                    top: 0 !important;
                    left: 0 !important;
                    width: 100% !important;
                    height: 100% !important;
                    background: rgba(0, 0, 0, 0.5) !important;
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    z-index: 2147483647 !important;
                    opacity: 0;
                    visibility: hidden;
                    transition: all 0.3s ease !important;
                }

                .csdn-md-modal.show {
                    opacity: 1 !important;
                    visibility: visible !important;
                }

                .csdn-md-modal-content {
                    background: white !important;
                    border-radius: 12px !important;
                    padding: 24px !important;
                    max-width: 500px !important;
                    width: 90% !important;
                    max-height: 80vh !important;
                    overflow-y: auto !important;
                    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3) !important;
                    transform: scale(0.9);
                    transition: transform 0.3s ease !important;
                }

                .csdn-md-modal.show .csdn-md-modal-content {
                    transform: scale(1) !important;
                }

                .csdn-md-modal-title {
                    font-size: 18px !important;
                    font-weight: bold !important;
                    margin-bottom: 16px !important;
                    color: #333 !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-modal-body {
                    margin-bottom: 20px !important;
                }

                .csdn-md-form-group {
                    margin-bottom: 16px !important;
                }

                .csdn-md-form-label {
                    display: block !important;
                    font-size: 14px !important;
                    color: #666 !important;
                    margin-bottom: 6px !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-form-input {
                    width: 100% !important;
                    padding: 10px 12px !important;
                    border: 1px solid #ddd !important;
                    border-radius: 6px !important;
                    font-size: 14px !important;
                    box-sizing: border-box !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-form-input:focus {
                    outline: none !important;
                    border-color: #667eea !important;
                }

                .csdn-md-modal-footer {
                    display: flex !important;
                    justify-content: flex-end !important;
                    gap: 12px !important;
                }

                .csdn-md-btn {
                    padding: 10px 20px !important;
                    border-radius: 6px !important;
                    font-size: 14px !important;
                    cursor: pointer !important;
                    border: none !important;
                    transition: all 0.2s ease !important;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                }

                .csdn-md-btn-primary {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%) !important;
                    color: white !important;
                }

                .csdn-md-btn-primary:hover {
                    opacity: 0.9 !important;
                }

                .csdn-md-btn-secondary {
                    background: #f0f0f0 !important;
                    color: #666 !important;
                }

                .csdn-md-btn-secondary:hover {
                    background: #e0e0e0 !important;
                }
            `;
            document.head.appendChild(style);
            console.log('[CSDN to Markdown] 样式已添加');
        }

        createButton() {
            // 检查是否已存在
            if (document.querySelector('.csdn-md-download-btn')) {
                console.log('[CSDN to Markdown] 按钮已存在，跳过创建');
                return;
            }

            const button = document.createElement('button');
            button.className = 'csdn-md-download-btn';
            button.innerHTML = 'MD';
            button.title = '下载为 Markdown';
            button.addEventListener('click', () => this.showModal());

            document.body.appendChild(button);
            this.button = button;
            console.log('[CSDN to Markdown] 按钮已创建并添加到页面');
        }

        showModal() {
            console.log('[CSDN to Markdown] 显示下载对话框');
            const extractor = new CSDNExtractor();
            const data = extractor.extract();
            console.log('[CSDN to Markdown] 提取的数据:', data);

            const modal = document.createElement('div');
            modal.className = 'csdn-md-modal show';
            modal.innerHTML = `
                <div class="csdn-md-modal-content">
                    <div class="csdn-md-modal-title">下载 Markdown</div>
                    <div class="csdn-md-modal-body">
                        <div class="csdn-md-form-group">
                            <label class="csdn-md-form-label">文件名</label>
                            <input type="text" class="csdn-md-form-input" id="csdn-md-filename" value="${this.sanitizeFilename(data.title)}.md">
                        </div>
                        <div class="csdn-md-form-group">
                            <label class="csdn-md-form-label">文章标题</label>
                            <input type="text" class="csdn-md-form-input" id="csdn-md-title" value="${data.title}">
                        </div>
                        <div class="csdn-md-form-group">
                            <label class="csdn-md-form-label">作者</label>
                            <input type="text" class="csdn-md-form-input" value="${data.author}" readonly>
                        </div>
                        <div class="csdn-md-form-group">
                            <label class="csdn-md-form-label">发布时间</label>
                            <input type="text" class="csdn-md-form-input" value="${data.date}" readonly>
                        </div>
                    </div>
                    <div class="csdn-md-modal-footer">
                        <button class="csdn-md-btn csdn-md-btn-secondary" id="csdn-md-cancel">取消</button>
                        <button class="csdn-md-btn csdn-md-btn-primary" id="csdn-md-confirm">下载</button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            modal.querySelector('#csdn-md-cancel').addEventListener('click', () => {
                this.closeModal(modal);
            });

            modal.querySelector('#csdn-md-confirm').addEventListener('click', () => {
                const filename = modal.querySelector('#csdn-md-filename').value;
                const title = modal.querySelector('#csdn-md-title').value;
                this.closeModal(modal);
                this.onDownload(filename, title);
            });

            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeModal(modal);
                }
            });
        }

        closeModal(modal) {
            modal.classList.remove('show');
            setTimeout(() => {
                modal.remove();
            }, 300);
        }

        sanitizeFilename(filename) {
            return filename
                .replace(/[\\/:*?"<>|]/g, '_')
                .replace(/\s+/g, '_')
                .substring(0, 100);
        }

        showToast(message) {
            const toast = document.createElement('div');
            toast.className = 'csdn-md-toast';
            toast.textContent = message;
            document.body.appendChild(toast);

            toast.offsetHeight;
            toast.classList.add('show');

            setTimeout(() => {
                toast.classList.remove('show');
                setTimeout(() => {
                    toast.remove();
                }, 300);
            }, 2000);
        }
    }

    // 主程序
    function init() {
        console.log('[CSDN to Markdown] 主程序开始执行');
        const extractor = new CSDNExtractor();
        const downloader = new Downloader();

        const ui = new UIController((filename, title) => {
            try {
                const data = extractor.extract();

                let markdown = '';
                markdown += '---\n';
                markdown += `title: "${title}"\n`;
                markdown += `author: "${data.author}"\n`;
                markdown += `date: "${data.date}"\n`;
                if (data.tags.length > 0) {
                    markdown += `tags: [${data.tags.map(t => `"${t}"`).join(', ')}]\n`;
                }
                if (data.category) {
                    markdown += `category: "${data.category}"\n`;
                }
                markdown += `source: "${data.url}"\n`;
                markdown += '---\n\n';
                markdown += data.content;
                markdown += '\n\n---\n';
                markdown += `> 原文链接: [${title}](${data.url})\n`;
                markdown += `> 作者: ${data.author}\n`;

                downloader.download(filename, markdown);
                ui.showToast('下载成功！');
            } catch (error) {
                console.error('[CSDN to Markdown] 下载失败:', error);
                ui.showToast('下载失败，请重试');
            }
        });

        console.log('[CSDN to Markdown] 插件已加载完成');
    }

    // 初始化逻辑
    function tryInit() {
        console.log('[CSDN to Markdown] 尝试初始化...');
        if (document.body) {
            init();
        } else {
            console.log('[CSDN to Markdown] body 未加载，等待...');
            setTimeout(tryInit, 100);
        }
    }

    // 页面加载完成后执行
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryInit);
    } else {
        tryInit();
    }

    // 监听 URL 变化（CSDN 是单页应用）
    let lastUrl = location.href;
    new MutationObserver(() => {
        const url = location.href;
        if (url !== lastUrl) {
            lastUrl = url;
            console.log('[CSDN to Markdown] URL 变化，重新初始化');
            setTimeout(tryInit, 1000);
        }
    }).observe(document, { subtree: true, childList: true });

})();

(function () {
    function injectPreviewNavGuard(htmlDoc) {
        const guardScript = `<script>
(function(){
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if(!a) return;
    var href = (a.getAttribute('href') || '').trim();
    if(!href || href.charAt(0) === '#'){
      e.preventDefault();
      var id = href.slice(1);
      if(!id){ window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      try { id = decodeURIComponent(id); } catch(_) {}
      var target = document.getElementById(id) || document.getElementsByName(id)[0];
      if(target) target.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if(!/^(https?:|mailto:|tel:)/i.test(href)){
      e.preventDefault();
      return;
    }
    if(!a.getAttribute('target')) a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  }, true);
  document.addEventListener('submit', function(e){
    var form = e.target;
    if(!form) return;
    var action = (form.getAttribute('action') || '').trim();
    if(!action || !/^https?:/i.test(action)) e.preventDefault();
  }, true);
})();
${'<'}/script>`;
        if (/<\/body>(?![\s\S]*<\/body>)/i.test(htmlDoc)) {
            return htmlDoc.replace(/<\/body>(?![\s\S]*<\/body>)/i, guardScript + '</body>');
        }
        return htmlDoc + guardScript;
    }

    const previewData = localStorage.getItem('preview');
    const iframe = document.getElementById('preview-iframe');
    if (previewData && iframe) {
        iframe.srcdoc = injectPreviewNavGuard(previewData);
        const titleMatch = previewData.match(/<title>(.*?)<\/title>/i);
        document.title = titleMatch?.[1]?.trim() || 'BrowserChat Preview';
    }
})();

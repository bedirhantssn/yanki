/** Sayfa ilk açılırken (React yüklenmeden) tema ve arka planı uygulayan betik: renk sıçraması olmasın. */
export const lookScript = `try{var p=JSON.parse(localStorage.getItem("topx:prefs")||"{}");document.documentElement.dataset.theme=p.theme||"dark";document.documentElement.dataset.backdrop=p.backdrop||"nebula"}catch(e){}`;

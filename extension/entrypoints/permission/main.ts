import './style.css'

// The side panel cannot show the microphone prompt, so this tab asks once for the whole extension.
const message = document.getElementById('message')!

navigator.mediaDevices
  .getUserMedia({ audio: true })
  .then((stream) => {
    stream.getTracks().forEach((track) => track.stop())
    message.classList.add('text-good')
    message.textContent = '已允許。可以關掉這個分頁，回到側邊欄按「開麥克風跟唱」。'
  })
  .catch((err: unknown) => {
    message.classList.add('text-danger')
    message.textContent = `沒有取得麥克風權限：${err instanceof Error ? err.message : String(err)}`
  })

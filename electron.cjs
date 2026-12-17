const {app,BrowserWindow}=require('electron');
const path=require('node:path');
function create(){const win=new BrowserWindow({width:1280,height:880,minWidth:360,minHeight:450,backgroundColor:'#0b0d11',autoHideMenuBar:true,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',event=>event.preventDefault());win.loadFile(path.join(__dirname,'dist','index.html'));}
app.whenReady().then(()=>{create();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)create();});});app.on('window-all-closed',()=>app.quit());

// v3.10.0: one-tap dismiss for every sheet — tapping the dimmed backdrop outside the
// dialog closes it. Clicks inside the dialog padding keep it open.
export function closeOnBackdropClick(event){
 const dialog=event.currentTarget;
 if(!dialog||event.target!==dialog)return;
 const rect=dialog.getBoundingClientRect();
 if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom){dialog.close();}
}

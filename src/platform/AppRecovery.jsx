// 모듈: platform/AppRecovery — 책임: 렌더 오류 경계(복구 화면·새로고침). 의존: ui/i18n.
import React from 'react';
import {translate,detectLanguage} from '../ui/i18n/index.js';
const tr=key=>translate(detectLanguage(typeof navigator!=='undefined'?navigator.language:'en'),key);
export class AppRecovery extends React.Component {
 constructor(props){super(props);this.state={error:null};}
 static getDerivedStateFromError(error){return {error};}
 componentDidCatch(error,info){console.error('Engine Lab recovery',error,info);}
 render(){if(!this.state.error)return this.props.children;return <main className="appRecovery" role="alert"><h1>{tr('recovery.title')}</h1><p>{tr('recovery.body')}</p><button className="primary" onClick={()=>location.reload()}>{tr('recovery.reload')}</button><button onClick={()=>window.engineLabRecover?.()}>{tr('recovery.refresh')}</button><details><summary>{tr('recovery.details')}</summary><pre>{String(this.state.error?.message||this.state.error)}</pre></details></main>;}
}

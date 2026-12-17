import React from 'react';
export class AppRecovery extends React.Component {
 constructor(props){super(props);this.state={error:null};}
 static getDerivedStateFromError(error){return {error};}
 componentDidCatch(error,info){console.error('Engine Lab recovery',error,info);}
 render(){if(!this.state.error)return this.props.children;return <main className="appRecovery" role="alert"><h1>Engine Lab needs a restart</h1><p>The simulator encountered an unexpected error. Your saved setups are retained.</p><button className="primary" onClick={()=>location.reload()}>Reload simulator</button><button onClick={()=>window.engineLabRecover?.()}>Refresh offline files</button><details><summary>Technical details</summary><pre>{String(this.state.error?.message||this.state.error)}</pre></details></main>;}
}

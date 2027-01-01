// Module: features/shared/Section — collapsible workspace section.
import React from 'react';
export function Section({title,children,open=false}){return <details className="workSection" open={open||undefined}><summary>{title}</summary><div className="sectionBody">{children}</div></details>;}

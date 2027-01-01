// Module: app/shell/SoundToggle — header/cockpit sound on/off quick toggle.
import React from 'react';
import {Icon} from '../../features/shared/Icon.jsx';
import {useUi} from '../../ui/UiContext.jsx';
export function SoundToggle({lab,className=''}){const {t}=useUi();return <button type="button" className={'quickToggle soundToggle '+(lab.sound?'selected ':'')+className} aria-pressed={lab.sound} aria-label={lab.sound?t('header.sound.ariaOn'):t('header.sound.ariaOff')} title={t('header.sound')} onClick={lab.toggleAudio}><Icon name={lab.sound?'sound':'mute'}/><span className="quickLabel">{lab.sound?t('header.sound.on'):t('header.sound.off')}</span></button>;}

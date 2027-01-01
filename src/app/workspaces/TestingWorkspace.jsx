// Module: app/workspaces/TestingWorkspace — physics checks and vehicle benchmark panel.
import React from 'react';
import {PhysicsTestsPanel} from '../../features/dyno/PhysicsTestsPanel.jsx';
import {VehicleProfilePanel} from '../../features/dyno/VehicleProfilePanel.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {Section} from '../../features/shared/Section.jsx';
export function TestingWorkspace({lab}){const {t}=useUi();return <><PhysicsTestsPanel key={lab.selectedVehicle?.id||lab.engine.id} engine={lab.engine}/>{lab.selectedVehicle&&<Section title={t('tests.benchmarks')} open><VehicleProfilePanel lab={lab} hideSelection/></Section>}</>;}

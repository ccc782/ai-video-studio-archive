import QtQuick.Shapes
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import Purchase 1.0
import MaterialPanel
import FunctionPanel

import VECreator
import GeneralBizUI
import HomeScene

Item {
    id: root
    property AdjustSettingHandleViewModel viewModel: null
    property var interactive: true
    readonly property real gapSize: 10
    height: enabledColorCurves.height + gapSize + 48 //48为tabContainer的高度，需要算上，否则窗口缩小后，滑动条的范围不能覆盖整个窗口
    property bool videoEnableColorCurve: true // 区分从video还是adjust调出的色轮
    onVisibleChanged: {
        if (viewModel) {
            viewModel.chromaPickFinished()
        }
    }

    LoadTipPanel {
        id: loadingImage
        anchors.fill: parent
        visible: !enabledColorCurves.visible
        isLoading: true

        anchors.centerIn: parent
        onSignalRetry: {
            isLoading = true
            viewModel.loadSmartColorPanelData(0);
        }
        Component.onCompleted: {}
    }

    PanelSettingsGroup{
        id:enabledColorCurves
        width: parent.width
        anchors {
            top: parent.top
            topMargin: gapSize
        }
        title: i18n.tr("pc_all_curves")
        deepLinkKey: FunctionPanelDeepLink.adjust_color_curves
        useReset: true
        useKeyFrame: false
        clip:false

        collapsible: false
        visible: viewModel.isAdjustMergeResourceLoaded
        checked: viewModel.colorCurvesEnableState === AdjustSettingHandleViewModel.CheckBoxOn
        isMix: viewModel.colorCurvesEnableState === AdjustSettingHandleViewModel.CheckBoxMix

        dataHeight:colorCurvesList.height
        onResetBtnClicked: {
            viewModel.resetAllColorCurves()
        }
        onCheckBtnClicked: {
            viewModel.setColorCurvesEnable(!checked)
        }
        Column {
            id: colorCurvesList
            spacing: gapSize
            width: parent.width
            anchors {
                top: enabledColorCurves.top
                topMargin: gapSize + 22
            }
            Repeater {
                id: allAdjustColorCurveItemView
                model: viewModel.colorCurvesData
                AdjustColorCurveItemView {
                    viewModel: root.viewModel
                    colorCurvesData: modelData
                    checked:enabledColorCurves.checked
                    onInteractiveChanged: {
                        for (let i=0; i<allAdjustColorCurveItemView.count; ++i) {
                            if (allAdjustColorCurveItemView.itemAt(i).interactive === false) {
                                root.interactive = false
                                return;
                            }
                        }
                        root.interactive = true;
                    }
                }
            }
        }
    }


}

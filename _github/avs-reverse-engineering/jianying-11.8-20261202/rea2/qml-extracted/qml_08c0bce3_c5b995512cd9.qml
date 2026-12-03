>import QtQuick
import FunctionPanel
import VECreator
import GeneralBiz
import GeneralBizUI
import FusionUI

PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: DraftInspectorTransitionBaseViewModel{}

    embeddedControlBarView: internal.controlBarContainer

    function applyToAllEnabled() {
        transitionSettingView.viewModel.applyAll();
    }

    Component.onCompleted: {
        viewModel.addSubViewModel(transitionSettingView.viewModel)
    }

    TransitionSettingPanelView {
        id: transitionSettingView
        anchors.fill: parent
    }

    QtObject {
        id: internal

        property Item controlBarContainer:
            Item {
            id: controlBarContainer
            anchors.fill: parent
            Row {
                spacing: 8
                topPadding: 8
                bottomPadding: 8
                rightPadding: 12
                layoutDirection: vePlatform.isOSWin() ? Qt.LeftToRight : Qt.RightToLeft
                anchors {
                    right: parent.right
                    top: parent.top
                    bottom: parent.bottom
                }

                VETextButton {
                    id: applyToAll
                    type: VECType.VETextButton_secondary1
                    width: 72
                    height: 20
                    title: i18n.tr("apply_all")

                    onReleased: {
                        root.applyToAllEnabled();
                    }
                }
            }
        }
    }

}

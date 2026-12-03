nimport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import HomeScene
import Update

import VECreator
LVModalDialog {
    id: root

    width: 402
    height: 400
    showCloseBtn: true
    title: i18n.tr("pc_cloud_member_add")
    property var checkedAndDisabledUids: []

    signal memberCheckChanged(var uid, bool checked)
    signal saveClicked()

    ColumnLayout {
        id: content
        anchors.fill: parent

        LVWindow.TitleBar {}

        ColumnLayout {
            spacing: 16
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.margins: 16

            EnterpriseSpaceAddMemberView {
                id: memberSettingsPage
                inCreateFlow: false
                addManager: false
                checkedAndDisabledUids: root.checkedAndDisabledUids
                Layout.fillWidth: true
                Layout.fillHeight: true
                onMemberCheckChanged: function(uid, checked) {
                    root.memberCheckChanged(uid, checked);
                }
            }

            RowLayout {
                id: buttonRow
                spacing: 8
                Layout.preferredHeight: 24
                Layout.fillWidth: true
                Layout.alignment: Qt.AlignRight
                LVButton {
                    visible: viewModel.canManageMember
                    Layout.preferredHeight: 24
                    Layout.preferredWidth: 86
                    text: i18n.tr("cancel_pc")
                    onClicked: root.close()
                }
                LVButton {
                    visible: viewModel.canManageMember
                    Layout.preferredHeight: 24
                    Layout.preferredWidth: 86
                    text: i18n.tr("college_add")
                    onClicked: {
                        root.saveClicked()
                        root.close()
                    }
                    primary: true
                }
            }
        }
    }
}

	}import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI

import VECreator
import GeneralBizUI
LVWindow {
    id: root

    property ImportDialogViewModel importViewModel: viewModel
    property var viewModel: null

    deleteOnClose: false
    fixedHeight: 143
    fixedWidth: 400
    modality: Qt.ApplicationModal
    resizable: false
    showMaxBtn: false
    showMinBtn: false
    title: importViewModel.titleText

    onClosing: {
        if (viewModel) {
            viewModel.close();
        }
    }

    LVWindow.TitleBar {
        id: titleBar
    }
    Item {
        id: content
        anchors.fill: parent
        anchors.topMargin: titleBar.height

        Text {
            id: progressLbl
            color: LVColor.Text_Primary
            font: LVFont.SubtitleRegular12
            text: importViewModel ? (importViewModel.progressText + importViewModel.currentIndex + '/' + importViewModel.totalCount) : ""

            anchors {
                left: parent.left
                leftMargin: 12
                top: parent.top
                topMargin: 16
            }
        }
        ProgressBar {
            id: progressBar
            width: 376
            height: 2
            value: importViewModel.currentIndex / importViewModel.totalCount

            background: Rectangle {
                anchors.fill: progressBar
                color: LVColor.Black5
                radius: 2
            }
            contentItem: Item {
                Rectangle {
                    color: LVColor.Brand_Primary_Default
                    width: progressBar.visualPosition * progressBar.width
                    height: progressBar.height
                    radius: 2
                }
            }

            anchors {
                left: parent.left
                leftMargin: 12
                top: parent.top
                topMargin: 50
            }
        }
        LVButton {
            id: cancelBtn
            text: i18n.tr("cancel")

            onClicked: {
                importViewModel.cancel();
            }

            anchors {
                bottom: parent.bottom
                bottomMargin: 16
                right: parent.right
                rightMargin: 12
            }
        }
    }
}

8import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI
import HomeScene
import Update

import VECreator
LVModalDialog {
    id: root

    property var viewModel: null
    property int currentPage: 0

    deleteOnClose: false
    showCloseBtn: true
    showMaxBtn: false
    showMinBtn: false
    enableFixMacBackgroundColor: true
    width: 402
    height: layout.height + titleBar.height
    title: {
        if(root.currentPage === 0)
            return i18n.tr("pc_corporation_invite_code")
        if(root.currentPage === 1)
            return i18n.tr("pc_corporation_joined_successful")
        return ""
    }

    onWidthChanged: {
        root.viewModel?.showCenter()
    }

    onHeightChanged: {
        root.viewModel?.showCenter()
    }

    onClosing: {
        viewModel?.close()
    }

    LVWindow.TitleBar {
        id: titleBar
    }

    Item {
        id: layout
        anchors{
            top: titleBar.bottom
        }

        width: parent.width
        height: {
            if(root.currentPage === 0)
                return bindPage.height
            if(root.currentPage === 1)
                return successPage.height
            return 128
        }


        EnterpriseJoinBindCodePage {
            id: bindPage
            width: parent.width
            viewModel: root.viewModel
            visible: currentPage === 0
        }

        EnterpriseJoinSuccessPage {
            id: successPage
            width: parent.width
            viewModel: root.viewModel
            visible: currentPage === 1
        }
    }

    Connections {
        target: viewModel
        function onBindSuccess() {
            root.currentPage = 1
        }
    }
}

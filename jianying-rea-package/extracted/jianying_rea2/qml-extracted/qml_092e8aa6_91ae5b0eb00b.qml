import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview
import account_service

QUIShapeRectangle {
    id: root
    property HomePageJiMengAssetInspectorViewModel viewModel:  HomePageJiMengAssetInspectorViewModel {
    }

    property string managerList: ""
    anchors.fill: parent

    onVisibleChanged: {
        viewModel.onRootVisibleChanged(visible);
    }

    StackLayout {
        id: stackLayout
        anchors{
            fill: parent
            topMargin: 46
        }

        currentIndex: viewModel.isAccountBound ? 1 : 0

        JiMengBindPage {
            viewModel: root.viewModel
            Layout.fillWidth: true
            Layout.fillHeight: true
            Layout.alignment: Qt.AlignVCenter | Qt.AlignHCenter
        }

        JiMengAssetInfoPage {
            viewModel: root.viewModel
            Layout.fillWidth: true
            Layout.fillHeight: true
        }
    }
}

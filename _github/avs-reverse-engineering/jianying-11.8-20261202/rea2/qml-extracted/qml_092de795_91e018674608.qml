Pimport QtQuick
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
    property HomePageCloudTeamInspectorViewModel viewModel: null
    property CloudEntryCategoryViewModel veListModel: viewModel == null ? null : viewModel.entryListModel

    property string managerList: ""
    anchors.fill: parent

    StackLayout {
        id: stackLayout
        anchors{
            fill: parent
            topMargin: 46
        }

        currentIndex: {
            if (!AccountQmlContext.isLogin)
                return 0
            else if (viewModel != null && viewModel.enterpriseCloudNotAllowed && viewModel.isEnterprise)
                return 1
            else
                return 2
        }

        onCurrentIndexChanged: {
            console.log("onCurrentIndexChanged:", currentIndex)
        }

        UnLoginPage {
            Layout.leftMargin: 24
            Layout.rightMargin: 24
            Layout.fillWidth: true
            Layout.fillHeight: true
        }

        Item {
            Layout.fillWidth: true
            Layout.fillHeight: true
            EnterpriseCloudNotAllowed {
                managerList: root.managerList
                anchors.bottomMargin: 46
            }
        }

        CloudSpaceInfoPage {
            viewModel: root.viewModel
            veListModel: root.veListModel
            Layout.fillWidth: true
            Layout.fillHeight: true
        }
    }
}

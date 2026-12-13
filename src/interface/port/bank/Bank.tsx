import { ReactNode, useRef } from 'react';
import useBuilding from '../hooks/useBuilding';
import { VendorMessageBoxType } from '../../quest/getMessageBoxes';
import BuildingMenu from '../../common/BuildingMenu';
import BuildingWrapper from '../BuildingWrapper';
import { borrow, deposit, repay, withdraw } from '../../../state/actionsPort';
import {
  getCreditLine,
  getDebt,
  getSavings,
  getGold,
  getRepayAmount,
} from '../../../state/selectors';
import InputNumber from '../../common/InputNumber';
import { t } from '../../../i18n/zhHant';

const bankOptions = ['Deposit', 'Withdraw', 'Borrow', 'Repay'] as const;
type BankOptions = (typeof bankOptions)[number];

export default function Bank() {
  const { selectOption, next, back, reset, state } =
    useBuilding<BankOptions>(true);

  const depositAmount = useRef(0);
  const withdrawAmount = useRef(0);
  const borrowAmount = useRef(0);

  const { option, step } = state;

  let vendorMessage: VendorMessageBoxType = {
    body: '歡迎光臨馬可波羅銀行地方分行。',
  };

  const menu = (
    <BuildingMenu
      options={bankOptions.map((s) => ({
        label: t(s),
        value: s,
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null || step === -1}
    />
  );

  let children: ReactNode;

  if (option === 'Deposit') {
    const gold = getGold();
    const savings = getSavings();

    if (step === 0) {
      if (!gold) {
        vendorMessage = {
          body: '您身上沒有可存入的金幣。',
          acknowledge: reset,
        };
      } else if (!savings) {
        vendorMessage = {
          body: '您的帳戶中沒有金幣。',
          acknowledge: next,
        };
      } else {
        vendorMessage = {
          body: `您的存款帳戶目前共有 ${savings} 枚金幣。`,
          acknowledge: next,
        };
      }
    }

    if (step === 1) {
      vendorMessage = {
        body: `您要存入多少金幣？（0－${gold}）`,
      };

      children = (
        <InputNumber
          limit={gold}
          onComplete={(amount) => {
            deposit(amount);
            depositAmount.current = amount;
            next();
          }}
          onCancel={reset}
        />
      );
    }

    if (step === 2) {
      vendorMessage = {
        body: `將存入 ${depositAmount.current} 枚金幣。每月利率為 3%。`,
        acknowledge: next,
      };
    }

    if (step === 3) {
      vendorMessage = {
        body: `您的存款帳戶目前共有 ${savings} 枚金幣。`,
        acknowledge: reset,
      };
    }
  }

  if (option === 'Withdraw') {
    const savings = getSavings();

    if (step === 0) {
      if (!savings) {
        vendorMessage = {
          body: '您的帳戶中沒有金幣。',
          acknowledge: reset,
        };
      } else {
        vendorMessage = {
          body: `您的存款帳戶目前共有 ${savings} 枚金幣。`,
          acknowledge: next,
        };
      }
    }

    if (step === 1) {
      vendorMessage = {
        body: `您要提領多少金幣？（0－${savings}）`,
      };

      children = (
        <InputNumber
          limit={savings}
          onComplete={(amount) => {
            withdraw(amount);
            withdrawAmount.current = amount;
            next();
          }}
          onCancel={reset}
        />
      );
    }

    if (step === 2) {
      vendorMessage = {
        body: `已從您的帳戶提領 ${withdrawAmount.current} 枚金幣。`,
        acknowledge: next,
      };
    }

    if (step === 3) {
      vendorMessage = {
        body: `您的存款帳戶目前共有 ${savings} 枚金幣。`,
        acknowledge: reset,
      };
    }
  }

  if (option === 'Borrow') {
    const creditLine = getCreditLine();

    if (step === 0) {
      if (creditLine > 0) {
        vendorMessage = {
          body: `您目前可貸款額度為 ${creditLine} 枚金幣。`,
          acknowledge: next,
        };
      } else {
        vendorMessage = {
          body: '由於您的信用紀錄不佳，我們無法提供貸款。',
          acknowledge: reset,
        };
      }
    }

    if (step === 1) {
      vendorMessage = {
        body: `您要借多少金幣？（0－${creditLine}）`,
      };

      children = (
        <InputNumber
          limit={creditLine}
          onComplete={(amount) => {
            borrow(amount);
            borrowAmount.current = amount;
            next();
          }}
          onCancel={reset}
        />
      );
    }

    if (step === 2) {
      vendorMessage = {
        body: `那麼我們將借給您 ${borrowAmount.current} 枚金幣。`,
        acknowledge: next,
      };
    }

    if (step === 3) {
      vendorMessage = {
        body: '每月利率為 10%，請妥善運用這筆貸款。',
        acknowledge: reset,
      };
    }
  }

  if (option === 'Repay') {
    const debt = getDebt();

    if (step === 0) {
      if (!debt) {
        vendorMessage = {
          body: '您目前沒有任何欠款。',
          acknowledge: reset,
        };
      } else {
        vendorMessage = {
          body: `您目前的欠款為 ${debt} 枚金幣。`,
          acknowledge: next,
        };
      }
    }

    if (step === 1) {
      const repayAmount = getRepayAmount();

      if (!repayAmount) {
        // this condition is not handled in the original game, and you get (0-0)
        vendorMessage = {
          body: '您身上沒有金幣可以償還貸款。',
          acknowledge: reset,
        };
      } else {
        vendorMessage = {
          body: `您要償還多少貸款？（0－${repayAmount}）`,
        };

        children = (
          <InputNumber
            limit={repayAmount}
            onComplete={(amount) => {
              repay(amount);
              next();
            }}
            onCancel={reset}
          />
        );
      }
    }

    if (step === 2) {
      vendorMessage = {
        body: '感謝您的還款。',
        acknowledge: next,
      };
    }

    if (step === 3) {
      if (!debt) {
        vendorMessage = {
          body: '您的貸款已全部還清！感謝您使用馬可波羅銀行。',
          acknowledge: reset,
        };
      } else {
        vendorMessage = {
          body: `您目前的欠款為 ${debt} 枚金幣。`,
          acknowledge: next,
        };
      }
    }

    if (step === 4) {
      vendorMessage = {
        body: '每月利率為 10%，請妥善運用這筆貸款。',
        acknowledge: reset,
      };
    }
  }

  if (step === -1) {
    vendorMessage = {
      body: '感謝您選擇馬可波羅銀行。',
      acknowledge: back,
    };
  }

  return (
    <BuildingWrapper
      buildingId="9"
      vendorMessageBox={vendorMessage}
      menu={menu}
    >
      {children}
    </BuildingWrapper>
  );
}

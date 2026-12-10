import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateApartmentDto, UpdateApartmentDto } from './create-apartment.dto.js';

describe('apartment rent amount validation', () => {
  it.each([-0.01, 'invalid', 12.345])('rejects invalid rent value %s', (monthlyRent) => {
    const dto = plainToInstance(CreateApartmentDto, { number: '1', floor: 1, area: 70, monthlyRent });
    expect(validateSync(dto).some((error) => error.property === 'monthlyRent')).toBe(true);
  });

  it('allows rent to be omitted or cleared when the apartment is not rented', () => {
    const create = plainToInstance(CreateApartmentDto, { number: '1', floor: 1, area: 70 });
    const clear = plainToInstance(UpdateApartmentDto, { monthlyRent: null });
    expect(validateSync(create)).toEqual([]);
    expect(validateSync(clear)).toEqual([]);
  });
});
